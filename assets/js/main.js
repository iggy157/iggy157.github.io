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
  const pageCount = dots.length;
  let page = 1; // ホームが初期ページ（左に Spotify）
  let unlocked = false;
  let startX = null;
  let startY = 0;
  let offsetX = 0;
  let dragging = false;
  let suppressClick = false;
  let pullCandidate = false;
  let pulling = false;
  let pullVelocity = 0;
  let pullLastY = 0;
  let pullLastT = 0;

  function setPage(next, animate = true) {
    page = Math.max(0, Math.min(pageCount - 1, next));
    track.style.transition = animate ? '' : 'none';
    track.style.transform = `translateX(${-page * (100 / pageCount)}%)`;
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

  // ===== ロック画面（iPhone 風: 上スワイプで開き、上端から引き下げて戻す）=====
  // progress: 0 = ロック中、1 = 開ききった状態。ドラッグ中は指に追従し、
  // ホーム画面は少し縮んだ状態から等倍に戻る（iPhone の解除アニメーション風）。
  function setLockProgress(progress, animate) {
    const height = window.innerHeight;
    lockScreen.style.transition = animate ? '' : 'none';
    root.style.transition = animate ? 'transform 0.55s cubic-bezier(0.32, 0.72, 0, 1), filter 0.55s ease' : 'none';
    lockScreen.style.transform = `translateY(${-progress * height}px)`;
    root.style.transform = `scale(${0.94 + 0.06 * progress})`;
    root.style.filter = `brightness(${0.82 + 0.18 * progress})`;
  }

  function settleLock(open) {
    unlocked = open;
    lockScreen.classList.toggle('is-unlocked', open);
    // インライン指定を消して CSS の遷移（translateY(-100%) / 0）へ戻す
    lockScreen.style.transition = '';
    lockScreen.style.transform = '';
    root.style.transition = 'transform 0.55s cubic-bezier(0.32, 0.72, 0, 1), filter 0.55s ease';
    root.style.transform = open ? '' : 'scale(0.94)';
    root.style.filter = open ? '' : 'brightness(0.82)';
    if (open) root.focus({ preventScroll: true });
  }

  function unlock() {
    if (unlocked) return;
    settleLock(true);
  }

  function lock() {
    if (!unlocked) return;
    settleLock(false);
  }

  // ロック画面: ドラッグで持ち上げて開く（マウスはクリックでも開く）
  let lockDrag = null;
  lockScreen.addEventListener('pointerdown', (event) => {
    lockDrag = { startY: event.clientY, lastY: event.clientY, lastT: performance.now(), velocity: 0, moved: false };
  });
  lockScreen.addEventListener('pointermove', (event) => {
    if (!lockDrag || unlocked) return;
    const dy = event.clientY - lockDrag.startY;
    if (Math.abs(dy) > 4) lockDrag.moved = true;
    const now = performance.now();
    if (now > lockDrag.lastT) {
      lockDrag.velocity = (event.clientY - lockDrag.lastY) / (now - lockDrag.lastT);
      lockDrag.lastY = event.clientY;
      lockDrag.lastT = now;
    }
    // 下方向は抵抗をかけて少しだけ引ける
    const progress = dy < 0
      ? Math.min(1, -dy / window.innerHeight)
      : Math.max(-0.04, dy / window.innerHeight * 0.3);
    setLockProgress(progress, false);
  });
  function finishLockDrag(event) {
    if (!lockDrag) return;
    const dy = event.clientY - lockDrag.startY;
    const flickUp = lockDrag.velocity < -0.45;
    const draggedUp = -dy > window.innerHeight * 0.22;
    const clicked = event.pointerType === 'mouse' && !lockDrag.moved;
    lockDrag = null;
    if (clicked || flickUp || draggedUp) {
      settleLock(true);
    } else {
      settleLock(false);
    }
  }
  lockScreen.addEventListener('pointerup', finishLockDrag);
  lockScreen.addEventListener('pointercancel', () => { lockDrag = null; settleLock(false); });

  root.tabIndex = -1;
  root.addEventListener('pointerdown', (event) => {
    if (!unlocked) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target.closest('.page-pager, input, textarea, select')) return;
    startX = event.clientX;
    startY = event.clientY;
    offsetX = 0;
    dragging = false;
    // 上端（ステータスバー付近）からの引き下げでロック画面を戻せる
    pullCandidate = event.clientY <= 84;
    pulling = false;
    pullVelocity = 0;
    pullLastY = event.clientY;
    pullLastT = performance.now();
  });

  root.addEventListener('pointermove', (event) => {
    if (!unlocked || startX === null) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (pullCandidate && !dragging && dy > 8 && dy > Math.abs(dx)) {
      pulling = true;
    }
    if (pulling) {
      const now = performance.now();
      if (now > pullLastT) {
        pullVelocity = (event.clientY - pullLastY) / (now - pullLastT);
        pullLastY = event.clientY;
        pullLastT = now;
      }
      // ロック画面の下端が指の位置そのものについてくる
      const progress = Math.max(0, Math.min(1, 1 - event.clientY / window.innerHeight));
      setLockProgress(progress, false);
      return;
    }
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
    const min = -(pageCount - 1) * width;
    let position = base + dx;
    // 端では iPhone のように抵抗をかけて少しだけ引っ張れる
    if (position > 0) position = position * 0.35;
    if (position < min) position = min + (position - min) * 0.35;
    track.style.transform = `translateX(${position}px)`;
  });

  function finishDrag(event) {
    if (startX === null) return;
    if (pulling) {
      const dy = (event ? event.clientY : startY) - startY;
      pulling = false;
      pullCandidate = false;
      startX = null;
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 350);
      // 勢いでは決めず、指を離した位置だけで決める（画面の45%より下ならロック）
      const releaseY = event ? event.clientY : startY;
      if (releaseY > window.innerHeight * 0.45) {
        settleLock(false);
      } else {
        settleLock(true);
      }
      return;
    }
    if (dragging && Math.abs(offsetX) > 10) {
      suppressClick = true;
      // ドラッグ直後のクリックだけを止める（次のタップまで持ち越さない）
      setTimeout(() => { suppressClick = false; }, 350);
    }
    if (dragging && Math.abs(offsetX) > Math.min(70, root.clientWidth * 0.18)) {
      setPage(page + (offsetX < 0 ? 1 : -1));
    } else {
      setPage(page);
    }
    root.classList.remove('is-dragging');
    startX = null;
    dragging = false;
  }

  root.addEventListener('touchmove', (event) => {
    if (pulling) event.preventDefault();
  }, { passive: false });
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
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      lock();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setPage(page + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setPage(page - 1);
    }
  });

  // /#home-screen や /#profile-screen で直接開かれたらロックを飛ばす
  setPage(page, false);
  const hashPages = { '#spotify-screen': 0, '#home-screen': 1, '#profile-screen': 2, '#news-screen': 3, '#search-screen': 4 };
  if (location.hash in hashPages) {
    setPage(hashPages[location.hash], false);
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

// ===== Site search (検索ページ) =====
(function initSiteSearch() {
  const input = document.getElementById('site-search-input');
  const resultsEl = document.getElementById('site-search-results');
  const chipsEl = document.getElementById('site-search-chips');
  const index = window.SITE_SEARCH_INDEX || [];
  if (!input || !resultsEl) return;

  function currentLang() {
    return document.body.classList.contains('lang-ja') ? 'ja' : 'en';
  }
  function normalize(text) {
    return (text || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function render() {
    const lang = currentLang();
    input.placeholder = lang === 'ja' ? 'キーワードで検索' : 'Search by keyword';
    const query = normalize(input.value);
    const words = query.split(' ').filter(Boolean);
    const pool = index.filter((e) => e.lang === lang || e.lang === 'both');
    let hits;
    if (!words.length) {
      hits = pool.filter((e) => e.type === 'News').slice(0, 5);
    } else {
      hits = pool
        .map((e) => {
          const title = normalize(e.title);
          const hay = title + ' ' + normalize(e.body) + ' ' + normalize(e.keywords) + ' ' + normalize(e.type);
          const synonyms = {
            '表彰': ['表彰', '受賞', '優秀ポスター賞', 'award'],
            'award': ['award', '表彰', '受賞'],
            'スライド': ['スライド', 'slides', 'pdf'],
            'slides': ['slides', 'スライド', 'pdf'],
            '人狼': ['人狼', 'aiwolf'],
            'aiwolf': ['aiwolf', '人狼'],
          };
          const matches = (w) => (synonyms[w] || [w]).some((v) => hay.includes(v));
          if (!words.every(matches)) return null;
          const score = words.reduce((sum, w) => sum + (title.includes(w) ? 3 : 1), 0);
          return { e, score };
        })
        .filter(Boolean)
        .sort((a, b) => b.score - a.score)
        .slice(0, 30)
        .map((h) => h.e);
    }
    resultsEl.innerHTML = '';
    if (!hits.length) {
      const p = document.createElement('p');
      p.className = 'search-empty';
      p.textContent = lang === 'ja' ? '見つかりませんでした。別のキーワードで試してみてください。' : 'No results. Try another keyword.';
      resultsEl.appendChild(p);
      return;
    }
    hits.forEach((e) => {
      const a = document.createElement('a');
      a.className = 'search-result';
      a.href = e.url;
      if (e.external) { a.target = '_blank'; a.rel = 'noreferrer'; }
      const type = document.createElement('span');
      type.className = 'search-result-type';
      type.textContent = e.type;
      const title = document.createElement('div');
      title.className = 'search-result-title';
      title.textContent = e.title + (e.external ? ' ↗' : '');
      a.append(type, title);
      if (e.body) {
        const body = document.createElement('div');
        body.className = 'search-result-body';
        body.textContent = e.body.replace(/[#>*`]/g, '');
        a.appendChild(body);
      }
      resultsEl.appendChild(a);
    });
  }

  const chips = {
    ja: ['表彰', '人狼', 'スライド', 'RAKSUL', 'モデル選定'],
    en: ['award', 'AIWolf', 'slides', 'RAKSUL', 'model selection'],
  };
  function renderChips() {
    chipsEl.innerHTML = '';
    chips[currentLang()].forEach((word) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = word;
      b.addEventListener('click', () => { input.value = word; render(); });
      chipsEl.appendChild(b);
    });
  }

  input.addEventListener('input', render);
  document.querySelectorAll('[data-lang-switch]').forEach((btn) => {
    btn.addEventListener('click', () => setTimeout(() => { renderChips(); render(); }, 0));
  });
  renderChips();
  render();
})();

// ===== Spotify Playlist player (ジャケットをタップで再生) =====
(function initSpotifyPlayer() {
  const cover = document.getElementById('spotify-cover');
  const wrap = document.getElementById('spotify-embed-wrap');
  const mount = document.getElementById('spotify-embed');
  if (!cover || !wrap || !mount) return;
  const trackId = mount.dataset.trackId;
  let controller = null;
  let pendingPlay = false;

  function setIcon(playing) {
    cover.querySelector('.icon-play').style.display = playing ? 'none' : '';
    cover.querySelector('.icon-pause').style.display = playing ? '' : 'none';
    cover.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }

  window.onSpotifyIframeApiReady = (IFrameAPI) => {
    IFrameAPI.createController(
      mount,
      { uri: 'spotify:track:' + trackId, width: '100%', height: 152 },
      (c) => {
        controller = c;
        c.addListener('playback_update', (e) => setIcon(!e.data.isPaused));
        if (pendingPlay) { pendingPlay = false; c.play(); }
      }
    );
  };
  const script = document.createElement('script');
  script.src = 'https://open.spotify.com/embed/iframe-api/v1';
  script.async = true;
  document.body.appendChild(script);

  cover.addEventListener('click', () => {
    wrap.hidden = false;
    if (controller) {
      controller.togglePlay();
    } else {
      pendingPlay = true;
      setIcon(true);
      // API が読めない環境では通常の埋め込みに切り替える
      setTimeout(() => {
        if (!controller && !mount.querySelector('iframe')) {
          const iframe = document.createElement('iframe');
          iframe.src = 'https://open.spotify.com/embed/track/' + trackId + '?utm_source=generator&theme=0&autoplay=1';
          iframe.width = '100%';
          iframe.height = '152';
          iframe.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
          mount.appendChild(iframe);
        }
      }, 2500);
    }
  });
})();
