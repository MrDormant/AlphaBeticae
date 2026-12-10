export default function Header() {
  const soundOn = Store.data.sound !== false;
  const user = Auth.user;

  const toggleSound = () => {
    Store.data.sound = !Store.data.sound;
    if (!Store.data.sound && window.ClipAudio) window.ClipAudio.hush();
    Store.save();
  };

  const logout = () => {
    Auth.logout();
    location.hash = '#/';
    Alfa.route();
  };

  return (
    <header className="topbar">
      <a className="logo" href="#/">
        <span className="logo-ru">АЛФАБЭТИКА</span>
        <span className="logo-en">
          <span className="v">A</span>LF<span className="v">A</span>B<span className="v">E</span>T<span className="v">I</span>C<span className="v">A</span>
        </span>
        <span className="logo-sub">EN → RU · STARTER</span>
      </a>
      <div className="vowel-banner">
        <span>Aа[a]</span><span>Oо[o]</span><span>Ээ[e]</span><span>Ыы[ɪ:]</span><span>Ии[ɪ]</span><span>Уу[u]</span>
      </div>
      <div className="topbar-right">
        <div id="user-box" className="user-box">
          {user ? (
            <>
              <a className="user-name" href="#/profile" title="Profile">👤 {user.login}</a>
              <button className="btn ghost small" type="button" onClick={logout}>Log out</button>
            </>
          ) : (
            <>
              <a className="user-name" href="#/profile" title="Local profile on this device">🏅 Profile</a>
              <a className="btn ghost small auth-top" href="#/auth" title="Save progress and profile">Sign in / Register</a>
            </>
          )}
        </div>
        <span className="stars-total" title="My stars">★ <span id="stars-count">{Store.stars()}</span></span>
        <button id="sound-toggle" className="icon-btn" type="button" title="Sound" aria-label="Sound" onClick={toggleSound}>
          {soundOn ? '🔊' : '🔇'}
        </button>
      </div>
    </header>
  );
}
