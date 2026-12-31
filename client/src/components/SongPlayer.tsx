/**
 * @module components/SongPlayer
 *
 * The song Poseidon names when he is asked about music. It plays the official video from YouTube.
 * Nothing is loaded from YouTube until the song is opened, and closing it stops the music.
 */
import { useEffect } from 'react';
import type { ReplySong } from '@museum/shared';
import './SongPlayer.css';

interface SongPlayerProps {
  song: ReplySong;
  /** Whether the video is there. It starts by itself, unless the browser wants a tap first. */
  isOpen: boolean;
  /** Called when the visitor plays or stops the song. */
  onToggle?: () => void;
  /** Called when the video appears, so the feed can keep it in view. */
  onGrow?: () => void;
}

export default function SongPlayer({ song, isOpen, onToggle, onGrow }: SongPlayerProps) {
  useEffect(() => {
    if (isOpen) onGrow?.();
  }, [isOpen, onGrow]);

  return (
    <div className="song-player">
      {isOpen && (
        <iframe
          className="song-player-video"
          src={`https://www.youtube-nocookie.com/embed/${song.youtubeId}?autoplay=1&playsinline=1&rel=0`}
          title={`${song.title} by ${song.artist}`}
          allow="autoplay; encrypted-media; picture-in-picture"
          // YouTube refuses to play when it is not told which site the video is on.
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      )}
      <div className="song-player-bar">
        <p className="song-player-name">
          <span className="song-player-title">{song.title}</span>
          <span className="song-player-artist">{song.artist}</span>
        </p>
        <button
          type="button"
          className="song-player-btn"
          onClick={onToggle}
          aria-label={isOpen ? 'Stop the song' : `Play ${song.title}`}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
            {isOpen ? (
              <rect x="1.5" y="1.5" width="9" height="9" rx="1" />
            ) : (
              <path d="M2.5 1v10l8-5z" />
            )}
          </svg>
          {isOpen ? 'Stop' : 'Play'}
        </button>
      </div>
    </div>
  );
}
