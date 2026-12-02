import * as homeService from "../services/home.service.js";

/**
 * Controller lấy dữ liệu trang chủ đề xuất
 */
export async function getHomeRecommendationsController(req, res) {
  try {
    const {
      limit,
      songLimit = limit || 10,
      albumLimit = limit || 10,
      artistLimit = limit || 10,
      topicLimit = limit || 10,
    } = req.query;
    const userId = req.user?.id || req.query.userId;

    const data = await homeService.getHomeRecommendations({
      songLimit,
      albumLimit,
      artistLimit,
      topicLimit,
      userId,
    });

    res.status(200).json({
      success: true,
      message: "Get home recommendations successfully",
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
}

/**
 * Controller lấy dữ liệu đề xuất ngẫu nhiên có phân trang (bài hát, nghệ sĩ, album)
 */
export async function getRandomPaginatedHomeController(req, res) {
  try {
    const {
      page = 1,
      limit = 5,
      itemsPerSection,
      seed,
    } = req.query;
    const userId = req.user?.id || req.query.userId;

    const data = await homeService.getRandomPaginatedHome({
      page,
      limit,
      itemsPerSection,
      seed,
      userId,
    });

    res.status(200).json({
      success: true,
      message: "Get random home recommendations successfully",
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
}
