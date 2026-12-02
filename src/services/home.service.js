import crypto from "crypto";
import Song from "../models/song.model.js";
import Album from "../models/album.model.js";
import { Artist } from "../models/artist.model.js";
import Topic from "../models/topic.model.js";
import { attachIsFavoriteToSongs } from "./favorite.service.js";

/**
 * Lấy dữ liệu đề xuất trang chủ bao gồm bài hát, album, nghệ sĩ và chủ đề
 * @param {Object} options
 * @param {number} [options.songLimit=10] - Số lượng bài hát đề xuất
 * @param {number} [options.albumLimit=10] - Số lượng album đề xuất
 * @param {number} [options.artistLimit=10] - Số lượng nghệ sĩ đề xuất
 * @param {number} [options.topicLimit=10] - Số lượng chủ đề đề xuất
 * @param {string|mongoose.Types.ObjectId} [options.userId=null] - ID của người dùng nếu có
 * @returns {Promise<{songs: Array, albums: Array, artists: Array, topics: Array}>}
 */
export async function getHomeRecommendations({
  songLimit = 10,
  albumLimit = 10,
  artistLimit = 10,
  topicLimit = 10,
  userId = null,
} = {}) {
  const [songs, albums, artists, topics] = await Promise.all([
    // Bài hát đề xuất (ưu tiên theo lượt nghe cao và mới nhất)
    Song.find()
      .sort({ plays: -1, createdAt: -1 })
      .limit(Number(songLimit))
      .populate("artistIds", "name avatar bio")
      .populate("albumId", "title coverImage releaseDate")
      .populate("topicIds", "name slug coverImage type color")
      .lean(),

    // Album đề xuất (mới nhất hoặc theo ngày phát hành)
    Album.find()
      .sort({ releaseDate: -1, createdAt: -1 })
      .limit(Number(albumLimit))
      .populate("artistId", "name avatar")
      .lean(),

    // Nghệ sĩ đề xuất
    Artist.find()
      .sort({ createdAt: -1 })
      .limit(Number(artistLimit))
      .lean(),

    // Chủ đề đề xuất đang hoạt động
    Topic.find({ isActive: true })
      .sort({ createdAt: -1 })
      .limit(Number(topicLimit))
      .lean(),
  ]);

  const songsWithFavorite = await attachIsFavoriteToSongs(songs, userId);

  return {
    songs: songsWithFavorite,
    albums,
    artists,
    topics,
  };
}

function hashSeed(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seedStr) {
  let state = hashSeed(seedStr) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithSeed(items, seedStr) {
  const arr = [...items];
  const rng = createSeededRng(seedStr);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const SECTION_TITLES = {
  songs: [
    "Gợi ý bài hát cho bạn",
    "Có thể bạn sẽ thích",
    "Giai điệu ngẫu nhiên",
    "Nghe gì hôm nay",
  ],
  albums: [
    "Album nổi bật",
    "Tuyển tập album",
    "Khám phá album mới",
    "Album dành cho bạn",
  ],
  artists: [
    "Nghệ sĩ đề xuất",
    "Nghệ sĩ có thể bạn thích",
    "Khám phá nghệ sĩ",
    "Gương mặt nổi bật",
  ],
};

/**
 * Tạo danh sách các section ngẫu nhiên (songs, albums, artists) xen kẽ nhau
 * và phân trang ổn định theo `seed` giống trang chủ Spotify.
 */
export async function getRandomPaginatedHome({
  page = 1,
  limit = 5,
  itemsPerSection,
  seed,
  userId = null,
} = {}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(20, Math.max(1, Number(limit) || 5));
  const fixedSectionSize = itemsPerSection
    ? Math.min(20, Math.max(1, Number(itemsPerSection)))
    : null;
  const activeSeed = seed ? String(seed) : crypto.randomBytes(6).toString("hex");
  const rng = createSeededRng(`${activeSeed}:layout`);

  const [songIdDocs, artistIdDocs, albumIdDocs] = await Promise.all([
    Song.find().select("_id").lean(),
    Artist.find().select("_id").lean(),
    Album.find().select("_id").lean(),
  ]);

  const pools = {
    songs: shuffleWithSeed(
      songIdDocs.map((doc) => doc._id),
      `${activeSeed}:songs`
    ),
    albums: shuffleWithSeed(
      albumIdDocs.map((doc) => doc._id),
      `${activeSeed}:albums`
    ),
    artists: shuffleWithSeed(
      artistIdDocs.map((doc) => doc._id),
      `${activeSeed}:artists`
    ),
  };

  const cursors = { songs: 0, albums: 0, artists: 0 };
  const allSections = [];

  while (
    cursors.songs < pools.songs.length ||
    cursors.albums < pools.albums.length ||
    cursors.artists < pools.artists.length
  ) {
    const availableTypes = ["songs", "albums", "artists"].filter(
      (type) => cursors[type] < pools[type].length
    );

    const chosenType =
      availableTypes[Math.floor(rng() * availableTypes.length)];
    const remaining = pools[chosenType].length - cursors[chosenType];
    const desiredCount =
      fixedSectionSize ?? 3 + Math.floor(rng() * 4); // 3 đến 6 item mỗi section
    const count = Math.min(remaining, desiredCount);

    const ids = pools[chosenType].slice(
      cursors[chosenType],
      cursors[chosenType] + count
    );
    cursors[chosenType] += count;

    const titles = SECTION_TITLES[chosenType];
    const title = titles[Math.floor(rng() * titles.length)];

    allSections.push({
      type: chosenType,
      title,
      ids,
    });
  }

  const totalItems = allSections.length;
  const totalPages = Math.ceil(totalItems / pageSize);
  const start = (pageNum - 1) * pageSize;
  const pageSections = allSections.slice(start, start + pageSize);

  const songIdsToFetch = [];
  const albumIdsToFetch = [];
  const artistIdsToFetch = [];

  for (const section of pageSections) {
    if (section.type === "songs") songIdsToFetch.push(...section.ids);
    else if (section.type === "albums") albumIdsToFetch.push(...section.ids);
    else if (section.type === "artists") artistIdsToFetch.push(...section.ids);
  }

  const [songDocs, albumDocs, artistDocs] = await Promise.all([
    songIdsToFetch.length > 0
      ? Song.find({ _id: { $in: songIdsToFetch } })
          .populate("artistIds", "name avatar bio")
          .populate("albumId", "title coverImage releaseDate")
          .populate("topicIds", "name slug coverImage type color")
          .lean()
      : Promise.resolve([]),
    albumIdsToFetch.length > 0
      ? Album.find({ _id: { $in: albumIdsToFetch } })
          .populate("artistId", "name avatar")
          .lean()
      : Promise.resolve([]),
    artistIdsToFetch.length > 0
      ? Artist.find({ _id: { $in: artistIdsToFetch } }).lean()
      : Promise.resolve([]),
  ]);

  const songsWithFavorite =
    songDocs.length > 0
      ? await attachIsFavoriteToSongs(songDocs, userId)
      : [];

  const songMap = new Map(
    songsWithFavorite.map((doc) => [doc._id.toString(), doc])
  );
  const albumMap = new Map(
    albumDocs.map((doc) => [doc._id.toString(), doc])
  );
  const artistMap = new Map(
    artistDocs.map((doc) => [doc._id.toString(), doc])
  );

  const sections = pageSections.map((section) => {
    const map =
      section.type === "songs"
        ? songMap
        : section.type === "albums"
        ? albumMap
        : artistMap;

    return {
      type: section.type,
      title: section.title,
      items: section.ids
        .map((id) => map.get(id.toString()))
        .filter(Boolean),
    };
  });

  return {
    seed: activeSeed,
    sections,
    pagination: {
      page: pageNum,
      limit: pageSize,
      totalSections: totalItems,
      totalPages,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    },
  };
}

