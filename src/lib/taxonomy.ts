export const MOVIE_TYPES = [
  { slug: 'moi-cap-nhat', name: 'Mới cập nhật' },
  { slug: 'phim-bo', name: 'Phim bộ' },
  { slug: 'phim-le', name: 'Phim lẻ' },
  { slug: 'hoat-hinh', name: 'Hoạt hình' },
  { slug: 'tv-shows', name: 'TV Shows' },
] as const;

export const MOVIE_GENRES = [
  { slug: 'hanh-dong', name: 'Hành động' },
  { slug: 'tinh-cam', name: 'Tình cảm' },
  { slug: 'co-trang', name: 'Cổ trang' },
  { slug: 'hai-huoc', name: 'Hài hước' },
  { slug: 'kinh-di', name: 'Kinh dị' },
  { slug: 'vien-tuong', name: 'Viễn tưởng' },
  { slug: 'tam-ly', name: 'Tâm lý' },
  { slug: 'hinh-su', name: 'Hình sự' },
  { slug: 'phieu-luu', name: 'Phiêu lưu' },
  { slug: 'vo-thuat', name: 'Võ thuật' },
  { slug: 'bi-an', name: 'Bí ẩn' },
  { slug: 'chien-tranh', name: 'Chiến tranh' },
  { slug: 'than-thoai', name: 'Thần thoại' },
  { slug: 'khoa-hoc', name: 'Khoa học' },
  { slug: 'gia-dinh', name: 'Gia đình' },
  { slug: 'hoc-duong', name: 'Học đường' },
  { slug: 'chinh-kich', name: 'Chính kịch' },
  { slug: 'lich-su', name: 'Lịch sử' },
  { slug: 'am-nhac', name: 'Âm nhạc' },
  { slug: 'tai-lieu', name: 'Tài liệu' },
] as const;

export const MOVIE_COUNTRIES = [
  { slug: 'trung-quoc', name: 'Trung Quốc' },
  { slug: 'han-quoc', name: 'Hàn Quốc' },
  { slug: 'au-my', name: 'Âu Mỹ' },
  { slug: 'nhat-ban', name: 'Nhật Bản' },
  { slug: 'viet-nam', name: 'Việt Nam' },
  { slug: 'thai-lan', name: 'Thái Lan' },
  { slug: 'hong-kong', name: 'Hồng Kông' },
  { slug: 'dai-loan', name: 'Đài Loan' },
  { slug: 'anh', name: 'Anh' },
  { slug: 'phap', name: 'Pháp' },
  { slug: 'an-do', name: 'Ấn Độ' },
  { slug: 'duc', name: 'Đức' },
  { slug: 'nga', name: 'Nga' },
  { slug: 'canada', name: 'Canada' },
] as const;

export const MOVIE_YEARS: number[] = Array.from(
  { length: 2026 - 2010 + 1 },
  (_, i) => 2026 - i
);

export const SORT_OPTIONS = [
  { value: 'modified.time', label: 'Mới cập nhật' },
  { value: 'year', label: 'Năm phát hành' },
  { value: '_id', label: 'Mới thêm' },
] as const;
