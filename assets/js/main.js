// ===== Smooth scroll for internal hash links (if any) =====
document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
  anchor.addEventListener('click', (e) => {
    const targetId = anchor.getAttribute('href');
    if (!targetId || targetId === '#') return;

    const targetEl = document.querySelector(targetId);
    if (!targetEl) return;

    e.preventDefault();
    targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});

// ===== Scroll-to-top button =====
const toTopBtn = document.querySelector('.to-top');

function updateToTopVisibility() {
  if (!toTopBtn) return;
  const shouldShow = window.scrollY > window.innerHeight * 0.8;
  toTopBtn.style.display = shouldShow ? 'flex' : 'none';
}

if (toTopBtn) {
  toTopBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  window.addEventListener('scroll', updateToTopVisibility, { passive: true });
  updateToTopVisibility();
}

// ===== Status bar & lock screen time/date =====
const statusTimeEl = document.getElementById('status-time');
const lockTimeEl = document.getElementById('lock-time');
const lockDateEl = document.getElementById('lock-date');

function updateTimeAndDate() {
  const now = new Date();

  // Time
  const timeString = now.toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  if (statusTimeEl) statusTimeEl.textContent = timeString;
  if (lockTimeEl) lockTimeEl.textContent = timeString;

  // Date：ロック画面の日付は簡易にロケール表示
  if (lockDateEl) {
    const enDate = now.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    });
    const jaDate = now.toLocaleDateString('ja-JP', {
      month: 'numeric',
      day: 'numeric',
      weekday: 'short'
    });

    const enSpan = lockDateEl.querySelector('[data-lang="en"]');
    const jaSpan = lockDateEl.querySelector('[data-lang="ja"]');
    if (enSpan) enSpan.textContent = enDate;
    if (jaSpan) jaSpan.textContent = `${jaDate}`;
  }
}

updateTimeAndDate();
setInterval(updateTimeAndDate, 30 * 1000);

// ===== Language switching =====
const LANG_KEY = 'portfolio-lang';
const langButtons = document.querySelectorAll('[data-lang-switch]');

function applyLang(lang) {
  const body = document.body;
  if (!body) return;
  if (lang !== 'ja' && lang !== 'en') lang = 'en';

  body.classList.remove('lang-en', 'lang-ja');
  body.classList.add(`lang-${lang}`);
  document.documentElement.setAttribute('lang', lang === 'ja' ? 'ja' : 'en');

  langButtons.forEach((btn) => {
    const target = btn.getAttribute('data-lang-switch');
    btn.classList.toggle('active', target === lang);
  });

  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch (e) {
    // localStorage 使えない環境は無視
  }
}

langButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.getAttribute('data-lang-switch');
    applyLang(target);
  });
});

(function initLang() {
  let stored = null;
  try {
    stored = localStorage.getItem(LANG_KEY);
  } catch (e) {
    stored = null;
  }

  if (stored) {
    applyLang(stored);
    return;
  }

  const navLang = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
  const defaultLang = navLang.startsWith('ja') ? 'ja' : 'en';
  applyLang(defaultLang);
})();

// ===== Home/profile page swipe navigation =====
// iPhone のホーム画面と同じ向き: 左スワイプで 2 ページ目（自己紹介）、
// 右スワイプでホームへ戻る。ドット（● ○）と左右キーでも切り替わる。
(function initPortfolioPages() {
  const root = document.getElementById('portfolio-pages');
  const lockScreen = document.getElementById('lock-screen');
  if (!root || !lockScreen) return;

  const track = root.querySelector('.portfolio-track');
  const dots = Array.from(root.querySelectorAll('.page-dot'));
  let page = 0;
  let unlocked = false;
  let startX = null;
  let startY = 0;
  let offsetX = 0;
  let dragging = false;
  let suppressClick = false;

  function setPage(next, animate = true) {
    page = Math.max(0, Math.min(1, next));
    track.style.transition = animate ? '' : 'none';
    track.style.transform = `translateX(${-page * 50}%)`;
    if (!animate) {
      // 次の切り替えではアニメーションを戻す
      requestAnimationFrame(() => { track.style.transition = ''; });
    }
    dots.forEach((dot, index) => {
      const active = index === page;
      dot.classList.toggle('active', active);
      dot.setAttribute('aria-selected', String(active));
    });
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    lockScreen.classList.add('is-unlocked');
    root.focus({ preventScroll: true });
  }

  // ロック画面: 上スワイプで開く（マウスはクリックでも開く）
  let lockStartY = null;
  lockScreen.addEventListener('pointerdown', (event) => {
    lockStartY = event.clientY;
  });
  lockScreen.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'mouse') {
      unlock();
    } else if (lockStartY !== null && lockStartY - event.clientY > 36) {
      unlock();
    }
    lockStartY = null;
  });
  lockScreen.addEventListener('pointercancel', () => { lockStartY = null; });

  root.tabIndex = -1;
  root.addEventListener('pointerdown', (event) => {
    if (!unlocked) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target.closest('.page-pager')) return;
    startX = event.clientX;
    startY = event.clientY;
    offsetX = 0;
    dragging = false;
  });

  root.addEventListener('pointermove', (event) => {
    if (!unlocked || startX === null) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!dragging && Math.abs(dx) < 8) return;
    if (!dragging && Math.abs(dy) > Math.abs(dx)) {
      // 縦スクロールを優先して横ドラッグはやめる
      startX = null;
      return;
    }
    dragging = true;
    offsetX = dx;
    root.classList.add('is-dragging');
    const width = root.clientWidth;
    const base = -page * width;
    let position = base + dx;
    // 端では iPhone のように抵抗をかけて少しだけ引っ張れる
    if (position > 0) position = position * 0.35;
    if (position < -width) position = -width + (position + width) * 0.35;
    track.style.transform = `translateX(${position}px)`;
  });

  function finishDrag() {
    if (startX === null) return;
    if (dragging && Math.abs(offsetX) > 10) suppressClick = true;
    if (dragging && Math.abs(offsetX) > Math.min(70, root.clientWidth * 0.18)) {
      setPage(page + (offsetX < 0 ? 1 : -1));
    } else {
      setPage(page);
    }
    root.classList.remove('is-dragging');
    startX = null;
    dragging = false;
  }

  root.addEventListener('pointerup', finishDrag);
  root.addEventListener('pointercancel', finishDrag);
  // ドラッグ直後のクリックでアイコンやリンクが開かないようにする
  root.addEventListener('click', (event) => {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  dots.forEach((dot) => dot.addEventListener('click', () => setPage(Number(dot.dataset.page))));

  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!unlocked) {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowUp') {
        event.preventDefault();
        unlock();
      }
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setPage(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setPage(0);
    }
  });

  // /#home-screen や /#profile-screen で直接開かれたらロックを飛ばす
  if (location.hash === '#profile-screen') {
    setPage(1, false);
    unlock();
  } else if (location.hash === '#home-screen') {
    unlock();
  }
})();

// ===== App open animation for icons =====
document.querySelectorAll('.icon-card.app-link').forEach((icon) => {
  icon.addEventListener('click', (e) => {
    const href = icon.getAttribute('href');
    const isExternal = icon.target === '_blank' || /^https?:\/\//.test(href || '');

    if (!href || isExternal) {
      // 外部リンクやmailto等はそのまま
      return;
    }

    e.preventDefault();
    icon.classList.add('opening');

    setTimeout(() => {
      window.location.href = href;
    }, 130); // 軽く "ポチッ" としてからページ遷移
  });
});

// ===== External links open in a new tab =====
// Markdown 由来の本文リンクに target を付けて回る（サイト内リンクは除外）
document.querySelectorAll('.card a[href^="http"]').forEach((a) => {
  if (a.host !== window.location.host) {
    a.target = '_blank';
    a.rel = 'noreferrer';
  }
});

// ===== Favorites page (filter + "now") =====
(function initFavorites() {
  const root = document.querySelector('.favorites-page');
  if (!root) return;

  const search   = document.getElementById('favorite-search');
  const rows     = Array.from(root.querySelectorAll('[data-fav-row]'));
  const nowBar   = document.getElementById('favorite-now-bar');
  const nowEl    = document.getElementById('favorite-now');
  const sections = Array.from(root.querySelectorAll('.fav-section'));

  let playing = null;

  // ── "Now" 表示 ──
  function setPlaying(row) {
    if (playing) playing.classList.remove('is-playing');
    playing = row;
    if (!playing) {
      if (nowBar) nowBar.style.display = 'none';
      return;
    }

    playing.classList.add('is-playing');

    // .fav-name は既存JSとの互換用クラス
    const title = (
      playing.querySelector('.fav-card__name') ||
      playing.querySelector('.fav-name')
    )?.textContent?.trim() || '';

    const sec = playing.closest('.fav-section') || playing.closest('section');
    const cat = sec ? (sec.querySelector('h2')?.textContent?.trim() || '') : '';

    if (nowEl) nowEl.textContent = cat ? `${title} · ${cat}` : title;
    if (nowBar) nowBar.style.display = 'flex';

    if (playing.id) history.replaceState(null, '', `#${playing.id}`);
  }

  // カードクリック（リンクカード以外は "now" 選択）
  rows.forEach((r) => {
    if (!r.classList.contains('fav-card--link')) {
      r.style.cursor = 'pointer';
      r.addEventListener('click', () => setPlaying(r));
    }
  });

  // ── 検索フィルター ──
  if (search) {
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();

      rows.forEach((r) => {
        const hay = (r.getAttribute('data-search') || r.textContent || '').toLowerCase();
        r.style.display = hay.includes(q) ? '' : 'none';
      });

      // セクション内の全カード非表示 → セクションごと非表示
      sections.forEach((sec) => {
        const visible = sec.querySelectorAll('[data-fav-row]:not([style*="display: none"])');
        sec.style.display = visible.length === 0 ? 'none' : '';
      });
    });
  }

  // ── URLハッシュで初期選択 ──
  if (location.hash) {
    const el = document.getElementById(location.hash.slice(1));
    if (el && el.hasAttribute('data-fav-row')) {
      setTimeout(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setPlaying(el);
      }, 400);
    }
  }

  // ── 横スクロール: マウスホイールで横に送る (PC向け) ──
  root.querySelectorAll('.fav-scroll__track').forEach((track) => {
    track.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        track.scrollLeft += e.deltaY;
      }
    }, { passive: false });
  });
})();

// ===== ステータスバーに端末の実際の状態を反映する =====
// 取得できるブラウザでだけ動く。取得できない場合は飾りの表示のまま。
// 値はこのページの表示に使うだけで、どこにも送らない。

// バッテリー残量と充電中かどうか（Chrome / Edge / Android の Chrome）
(function initBattery() {
  const icon = document.querySelector('.status-icon.battery');
  const level = document.querySelector('.battery-level');
  if (!icon || !level || typeof navigator.getBattery !== 'function') return;

  navigator.getBattery().then((battery) => {
    const update = () => {
      const percent = Math.round(battery.level * 100);
      level.style.width = `${Math.max(8, percent)}%`;
      icon.classList.toggle('is-charging', battery.charging);
      icon.classList.toggle('is-low', !battery.charging && percent <= 20);
      icon.title = `${percent}%`;
    };
    update();
    battery.addEventListener('levelchange', update);
    battery.addEventListener('chargingchange', update);
  }).catch(() => {
    // 取得を拒否された場合は飾りのまま
  });
})();

// オフラインのときは電波・Wi-Fi のアイコンを薄くする（全ブラウザ）
(function initOnlineState() {
  const update = () => {
    document.body.classList.toggle('is-offline', navigator.onLine === false);
  };
  update();
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
})();
