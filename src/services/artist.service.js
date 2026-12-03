import { Artist } from "../models/artist.model.js";
import Album from "../models/album.model.js";
import Song from "../models/song.model.js";
import Favorite from "../models/favorite.model.js";
export async function createArtist(data) {
  return Artist.create(data);
}

export async function updateArtist(id, data) {
  const allowedFields = ["name", "avatar", "bio"];
  const updateData = {};

  for (const field of allowedFields) {
    if (data[field] !== undefined) {
      updateData[field] = data[field];
    }
  }

  if (Object.keys(updateData).length === 0) {
    throw new Error("No valid fields to update");
  }

  return Artist.findByIdAndUpdate(
    id,
    { $set: updateData },
    { new: true, runValidators: true }
  );
}

export async function getArtistById(id, userId) {
  const artist = await Artist.findById(id).lean();
  if (!artist) {
    return null;
  }

  const songs = await Song.find({
    artistIds: artist._id,
  })
    .populate("artistIds")
    .populate("albumId")
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

  // Nếu chưa đăng nhập
  if (!userId) {
    return {
      ...artist,
      songs: songs.map(song => ({
        ...song,
        isFavorite: false,
      })),
    };
  }

  const songIds = songs.map(song => song._id)
  

  const favorites = await Favorite.find({
    userId,
    songId: { $in: songIds },
  }).lean();

  const favoriteSongIds = new Set(
    favorites.map(favorite => favorite.songId.toString())
  );

  return {
    ...artist,
    songs: songs.map(song => ({
      ...song,
      isFavorite: favoriteSongIds.has(song._id.toString()),
    })),
  };
}

export async function getArtists({ page = 1, limit = 10 }) {
  page = Number(page);
  limit = Number(limit);

  const skip = (page - 1) * limit;

  const [artists, total] = await Promise.all([
    Artist.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Artist.countDocuments(),
  ]);

  return {
    artists,
    pagination: {
      page,
      limit,
      totalItems: total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page < Math.ceil(total / limit),
      hasPrevPage: page > 1,
    },
  };
}

export async function deleteArtist(id) {
  const artist = await Artist.findByIdAndDelete(id);
  if (!artist) {
    return null;
  }

  const albums = await Album.find({ artistId: artist._id }).select("_id").lean();
  const albumIds = albums.map((a) => a._id);

  await Promise.all([
    Song.updateMany(
      { artistIds: artist._id },
      { $pull: { artistIds: artist._id } }
    ),
    albumIds.length > 0
      ? Song.updateMany(
          { albumId: { $in: albumIds } },
          { $set: { albumId: null } }
        )
      : Promise.resolve(),
    Album.deleteMany({ artistId: artist._id }),
  ]);

  return artist;
}