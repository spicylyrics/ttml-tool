/**
 * LRCLIB API 返回的单曲数据结构
 * @see https://lrclib.net/docs
 */
export interface LrcLibTrack {
	id: number;
	/**
	 * 歌曲名
	 * @note 文档说是 `trackName` 但实际上返回的是 `name`
	 */
	name: string;
	artistName: string;
	albumName: string;
	duration: number;
	instrumental: boolean;
	/**
	 * 纯文本歌词
	 */
	plainLyrics: string | null;
	/**
	 * LRC 歌词
	 */
	syncedLyrics: string | null;
	/** The whole record as a Lyricsfile YAML document. */
	lyricsfile?: string | null;
	/** Whether `lyricsfile` times single words. */
	hasWordSync?: boolean;
}
