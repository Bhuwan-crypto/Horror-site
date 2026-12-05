'use client';

import { useEffect, useState } from 'react';

interface HorrorOverlayProps {
  username: string;
}

export default function HorrorOverlay({ username }: HorrorOverlayProps) {
  const [soundPrompt, setSoundPrompt] = useState(true);

  useEffect(() => {
    const handleKeyPress = () => {
      setSoundPrompt(false);
    };

    window.addEventListener('keydown', handleKeyPress);

    return () => {
      window.removeEventListener('keydown', handleKeyPress);
    };
  }, []);

  return (
    <>
      {/* Dark Vignette */}
      <div className="horror-vignette pointer-events-none" />

      {/* Horror Title */}
      <div className="horror-heading pointer-events-none">

        <p className="horror-label"></p>

        <h1 className="horror-title">
          DON'T LOOK
          <br />
          <span>BEHIND YOU</span>
        </h1>

        <p className="horror-subtitle">
          Some things are better left unseen.
          <br />
          And some things never leave.
        </p>

        <div className="horror-divider" />

        <p className="horror-warning">
          YOU ARE NOT ALONE.
        </p>

        {/* Visitor Identity */}
        <div className="entity-identity">
          <h2>{username}</h2>
          <span></span>
        </div>

      </div>

      {/* Bottom Horror Prompt */}
      {soundPrompt && (
        <div className="horror-prompt pointer-events-none">
          <span className="prompt-indicator">●</span>
          PRESS ANY KEY... IF YOU DARE
        </div>
      )}

      {/* Bottom Left Status */}
      <div className="horror-status pointer-events-none">
        <span>LOCATION: UNKNOWN</span>
        <span>STATUS: IN DANGER</span>
      </div>

      {/* Top Right */}
      <div className="horror-counter pointer-events-none">
        <span>ENTITY #001</span>
        <span>WATCHING YOU</span>
      </div>
    </>
  );
}