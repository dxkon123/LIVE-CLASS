import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode, type RefObject } from 'react';
import { useGame, liveRoom } from '../game/useGame';
import { GameStage } from '../game/GameStage';
import { GameControls } from '../game/GameControls';
import { STAGE_H, STAGE_W, emitTest, sendControl } from '../live/page';
import { asset } from '../live/asset';
import { voice } from '../live/voice';
import { sfx } from '../game/sfx';
import { Classmates } from './bots';
import { chooseVoice, chosenVoice, englishVoices, speechAvailable, unlockSpeech } from './speech';
import { clearBook } from './localServer';

const ME_KEY = 'live-class-en:me';
const BOTS_KEY = 'live-class-en:bots';
const SOUND_KEY = 'live-class-en:sound';

function readMe() {
  try {
    const raw = JSON.parse(localStorage.getItem(ME_KEY) || 'null');
    if (raw && typeof raw.username === 'string') return raw as { username: string; nickname: string };
  } catch {
    // ignore
  }
  const me = { username: `me-${Math.random().toString(36).slice(2, 8)}`, nickname: '' };
  try {
    localStorage.setItem(ME_KEY, JSON.stringify(me));
  } catch {
    // ignore
  }
  return me;
}
function readNum(key: string, fallback: number) {
  try {
    const n = Number(localStorage.getItem(key));
    return localStorage.getItem(key) === null || !Number.isFinite(n) ? fallback : n;
  } catch {
    return fallback;
  }
}
function save(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    // ignore
  }
}

/** Whole app for the single-file build. Starts with a tap (browsers only allow sound after a tap). */
export function StandaloneApp() {
  const [started, setStarted] = useState(false);
  if (!started) return <Splash onStart={() => setStarted(true)} />;
  return <Game />;
}

/**
 * Children are laid out at a fixed design size and scaled to the room there is. The look is the same on a phone-width
 * page and on a desktop-width blog that a phone shows zoomed out (Blogger desktop themes use a 1100 px wide page).
 * `wide` is a second design for rooms that are wider than tall (phone held sideways).
 */
function FitBox({ dw, dh, wide, children }: { dw: number; dh: number; wide?: { dw: number; dh: number }; children: ReactNode | ((isWide: boolean) => ReactNode) }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ k: 1, wide: false });
  const wdw = wide?.dw ?? 0;
  const wdh = wide?.dh ?? 0;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const calc = () => {
      const w = el.clientWidth || dw;
      // page height in page pixels (not changed by pinch zoom), so the box always fits on one screen
      const h = (document.documentElement.clientHeight || window.innerHeight) * 0.9;
      const useWide = wdw > 0 && w > h * 1.15;
      const d = useWide ? { dw: wdw, dh: wdh } : { dw, dh };
      // never more than 1.6x the design size on screen (a big desktop window)
      const zoom = window.visualViewport && window.visualViewport.scale > 0 ? window.visualViewport.scale : 1;
      const k = Math.max(0.2, Math.min(w / d.dw, h / d.dh, 1.6 / zoom));
      setFit((old) => (old.wide === useWide && Math.abs(old.k - k) < 0.002 ? old : { k, wide: useWide }));
    };
    calc();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(calc) : null;
    ro?.observe(el);
    window.addEventListener('resize', calc);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', calc);
    };
  }, [dw, dh, wdw, wdh]);
  const d = fit.wide ? { dw: wdw, dh: wdh } : { dw, dh };
  return (
    <div ref={box} className="flex w-full justify-center">
      <div style={{ width: d.dw * fit.k, height: d.dh * fit.k }} className="relative overflow-hidden rounded-2xl shadow-2xl">
        <div className="absolute left-0 top-0" style={{ width: d.dw, height: d.dh, transform: `scale(${fit.k})`, transformOrigin: 'top left' }}>
          {typeof children === 'function' ? children(fit.wide) : children}
        </div>
      </div>
    </div>
  );
}

function Splash({ onStart }: { onStart: () => void }) {
  // the whole picture starts the game (a big target on every screen); the yellow button is what the eye looks for
  const start = () => {
    unlockSpeech();
    sfx.unlock();
    onStart();
  };
  const button = 'rounded-full bg-gradient-to-b from-amber-300 to-amber-500 px-10 py-4 text-[22px] font-extrabold text-amber-950 shadow-[0_6px_0_#b45309] transition active:translate-y-[3px] active:shadow-[0_3px_0_#b45309]';
  const blurb = 'Unscramble the letters, solve emoji puzzles, mental math, riddles & history. Type your answer in the comment box — fastest answer gets the most points!';
  return (
    <FitBox dw={400} dh={711} wide={{ dw: 640, dh: 360 }}>
      {(isWide) =>
        isWide ? (
          <div data-start="" onClick={start} className="lc-splash relative h-full w-full cursor-pointer overflow-hidden bg-cover text-center text-white" style={{ backgroundImage: `url(${asset('/assets/bg/lop.webp')})`, backgroundColor: '#c8642a', backgroundPosition: 'center 12%' }}>
            <div className="absolute inset-0 bg-gradient-to-r from-black/10 via-black/50 to-black/85" />
            <img src={asset('/assets/nv/co-ngan/02-gioi-thieu.webp')} className="absolute bottom-[-6%] left-[6%] h-[96%] w-auto drop-shadow-2xl" alt="" />
            <div className="absolute bottom-0 right-0 top-0 z-10 flex w-[60%] flex-col items-center justify-center px-5">
              <div className="text-[12px] font-semibold uppercase tracking-[0.3em] text-amber-300">Interactive game show</div>
              <h1 className="mt-1 text-[34px] font-extrabold leading-tight drop-shadow-lg">🏫 LIVE-CLASS</h1>
              <p className="mt-1.5 text-[13.5px] leading-snug text-white/90">{blurb}</p>
              <button className={`mt-4 ${button}`}>▶ Start class</button>
              <div className="mt-3 text-[11.5px] text-white/70">Turn your sound on — the teacher reads every question aloud.</div>
            </div>
          </div>
        ) : (
          <div data-start="" onClick={start} className="lc-splash relative flex h-full w-full cursor-pointer flex-col items-center justify-end overflow-hidden bg-cover bg-top text-center text-white" style={{ backgroundImage: `url(${asset('/assets/bg/lop.webp')})`, backgroundColor: '#c8642a' }}>
            <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/30 to-black/85" />
            <img src={asset('/assets/nv/co-ngan/02-gioi-thieu.webp')} className="absolute left-[3%] top-[10%] h-[40%] w-auto drop-shadow-2xl" alt="" />
            <div className="relative z-10 w-full px-6 pb-8">
              <div className="text-[13px] font-semibold uppercase tracking-[0.3em] text-amber-300">Interactive game show</div>
              <h1 className="mt-1 text-[38px] font-extrabold leading-tight drop-shadow-lg">🏫 LIVE-CLASS</h1>
              <p className="mx-auto mt-2 max-w-[380px] text-[15px] leading-snug text-white/90">{blurb}</p>
              <button className={`mt-5 ${button}`}>▶ Start class</button>
              <div className="mt-3 text-[12px] text-white/70">Turn your sound on — the teacher reads every question aloud.</div>
            </div>
          </div>
        )
      }
    </FitBox>
  );
}

/** Is this the iPhone Safari with the floating bottom toolbar (Safari 26+)? With the keyboard open its address pill floats over the bottom of the page. */
function floatingBottomBar() {
  const ua = navigator.userAgent;
  if (!/iPhone|iPod/.test(ua) || /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)) return false;
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone || window.matchMedia?.('(display-mode: standalone)').matches;
  return !standalone && Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0) >= 26;
}

/** add the "web app" tags once, so "Add to Home Screen" opens the game full screen like an app */
function addAppMeta() {
  const tags: [string, string][] = [
    ['theme-color', '#020617'],
    ['mobile-web-app-capable', 'yes'],
    ['apple-mobile-web-app-capable', 'yes'],
    ['apple-mobile-web-app-status-bar-style', 'black-translucent'],
    ['apple-mobile-web-app-title', 'LIVE-CLASS'],
  ];
  for (const [name, content] of tags) {
    if (document.head.querySelector(`meta[name="${name}"]`)) continue;
    const m = document.createElement('meta');
    m.name = name;
    m.content = content;
    document.head.appendChild(m);
  }
}

/** is the device held sideways (not "is the window wider than tall": a phone keyboard makes a portrait window short) */
function heldSideways() {
  const t = window.screen?.orientation?.type;
  if (t) return t.startsWith('landscape');
  const o = (window as Window & { orientation?: number }).orientation;
  if (typeof o === 'number') return Math.abs(o) === 90;
  return !!window.matchMedia?.('(orientation: landscape)').matches;
}

// page settings while the app view is open: phone-width page at 1:1, no zoom (so focusing the answer box never zooms)
const APP_VIEWPORT = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no';

/** the visible screen in device-independent pixels, and how those map onto page pixels */
type Shape = { w: number; h: number; kx: number; ky: number; landscape: boolean; kbd: boolean };

/**
 * App view: the game takes the whole screen like an installed app.
 * - The game box is moved to <body> (no blog container can trap it) and the page behind is locked.
 * - The page is switched to a phone-width layout while the app view is open. A desktop-width blog (Blogger desktop
 *   themes are 1100 px wide) would otherwise show everything at a third of its size and make the phone zoom in when
 *   the answer box gets focus. The old setting is put back when the app view closes.
 * - The box always covers exactly the VISIBLE part of the screen (visualViewport: position and size), so the phone
 *   keyboard, browser toolbars and pinch zoom never push it around. It is checked again a few times a second because
 *   iPhones do not always report those changes.
 * - If a browser ignores the page-width switch, the game is drawn at the same on-screen size anyway (kx / ky).
 */
function useAppShell(on: boolean, wrap: RefObject<HTMLDivElement | null>, typing: RefObject<boolean>): [Shape, () => void] {
  const [shape, setShape] = useState<Shape>({ w: 360, h: 640, kx: 1, ky: 1, landscape: false, kbd: false });
  const again = useRef<() => void>(() => {});
  // layout effect: the box is already full screen on the first frame (no flash of the small in-page box)
  useLayoutEffect(() => {
    if (!on) return;
    const host = (wrap.current?.getRootNode() as ShadowRoot | null)?.host as HTMLElement | undefined;
    if (!host) return;
    const w = window as Window & { __LC_KEEP_VIEWPORT__?: boolean };
    addAppMeta();
    const html = document.documentElement;
    const body = document.body;
    const y = window.scrollY;
    const saved = { host: host.getAttribute('style'), html: html.getAttribute('style'), body: body.getAttribute('style') };

    // phone-width page while the app view is open
    const all = document.querySelectorAll<HTMLMetaElement>('meta[name="viewport"]');
    let vp: HTMLMetaElement | null = all.length ? all[all.length - 1] : null;
    const vpMade = !vp;
    const vpOld = vp ? vp.getAttribute('content') : null;
    if (!w.__LC_KEEP_VIEWPORT__) {
      if (!vp) {
        vp = document.createElement('meta');
        vp.name = 'viewport';
        document.head.appendChild(vp);
      }
      vp.setAttribute('content', APP_VIEWPORT);
    }

    const mark = document.createComment('live-class-en');
    host.parentNode?.insertBefore(mark, host);
    if (host.parentNode !== document.body) document.body.appendChild(host);
    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    html.style.background = '#020617'; // the strips next to the notch and under floating toolbars show this colour
    // iOS ignores overflow:hidden on the page; pinning the body is the only reliable scroll lock
    Object.assign(body.style, { position: 'fixed', top: '0', left: '0', right: '0', bottom: '0', width: '100%', overflow: 'hidden', overscrollBehavior: 'none', background: '#020617' });

    const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
    let baseH = 0;
    let baseLand: boolean | null = null;
    let lastCss = '';
    const place = () => {
      const vv = window.visualViewport;
      const vw = vv ? vv.width : window.innerWidth;
      const vh = vv ? vv.height : window.innerHeight;
      const left = vv ? vv.offsetLeft : 0;
      const top = vv ? vv.offsetTop : 0;
      if (!(vw > 0 && vh > 0)) return;
      const side = heldSideways();
      // page zoom: 1 on a phone-width page; a desktop-width page on a phone is zoomed out (about 0.36 for 1100 px)
      let s = vv && vv.scale > 0 ? vv.scale : 1;
      if (coarse) {
        // browsers that report "no zoom" although the page is clearly wider than the screen
        const dip = side ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
        if (dip > 200 && s > 0.9 && vw > dip * 1.25) s = dip / vw;
      }
      const W = Math.max(200, Math.round(vw * s));
      const H = Math.max(100, Math.round(vh * s));
      const css = `display:block;position:fixed;left:${left}px;top:${top}px;width:${vw}px;height:${vh}px;margin:0;padding:0;border:0;max-width:none;min-width:0;max-height:none;min-height:0;transform:none;z-index:2147483000;background:#020617;overflow:hidden;`;
      if (css !== lastCss) host.style.cssText = lastCss = css;
      const landscape = W >= 560 && (coarse ? side : W > H * 1.05);
      if (baseLand !== landscape) {
        baseLand = landscape;
        baseH = 0;
      }
      if (H > baseH) baseH = H;
      // keyboard open: a text box has focus and the visible height is clearly smaller than it was
      const kbd = coarse && !!typing.current && H < baseH - Math.max(120, baseH * 0.2);
      const kx = vw / W;
      const ky = vh / H;
      setShape((o) => (o.w === W && o.h === H && o.landscape === landscape && o.kbd === kbd && Math.abs(o.kx - kx) < 0.001 && Math.abs(o.ky - ky) < 0.001 ? o : { w: W, h: H, kx, ky, landscape, kbd }));
    };
    again.current = place;
    place();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', place);
    vv?.addEventListener('scroll', place);
    window.addEventListener('resize', place);
    window.addEventListener('orientationchange', place);
    const poll = window.setInterval(place, 300);
    return () => {
      window.clearInterval(poll);
      again.current = () => {};
      vv?.removeEventListener('resize', place);
      vv?.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
      window.removeEventListener('orientationchange', place);
      const restore = (el: HTMLElement, v: string | null) => (v === null ? el.removeAttribute('style') : el.setAttribute('style', v));
      restore(host, saved.host);
      restore(html, saved.html);
      restore(body, saved.body);
      if (vp && !w.__LC_KEEP_VIEWPORT__) vp.setAttribute('content', vpMade ? 'width=980' : vpOld ?? '');
      if (mark.parentNode) {
        mark.parentNode.insertBefore(host, mark);
        mark.remove();
      }
      window.scrollTo(0, y);
      window.setTimeout(() => window.scrollTo(0, y), 350); // again once the page has its old width back
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [on, wrap, typing]);
  return [shape, () => again.current()];
}

function Game() {
  const game = useGame();
  const v = game.view;
  const [me] = useState(readMe);
  const [nickname, setNickname] = useState(me.nickname);
  const [text, setText] = useState('');
  // app view (full screen, like an installed app) is the normal way to play; "Back to the page" leaves it
  const [app, setApp] = useState(true);
  // classmates, teacher controls, voice & tests, how to play: hidden in the ☰ menu
  const [menu, setMenu] = useState(false);
  // which text box has focus (the phone keyboard only counts as open while one has)
  const [focus, setFocus] = useState<'answer' | 'other' | null>(null);
  const typing = useRef(false);
  const [sound, setSound] = useState(() => readNum(SOUND_KEY, 1) > 0);
  const [botCount, setBotCount] = useState(() => readNum(BOTS_KEY, 8));
  const bots = useRef<Classmates | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(200);
  const [shape, replace] = useAppShell(app, wrap, typing);
  const [iosBar] = useState(floatingBottomBar);

  useEffect(() => {
    // automated tests set window.__LC_TEST__ before the page loads to read the game state; nothing happens otherwise
    const w = window as Window & { __LC_TEST__?: boolean; __lcRoom?: typeof liveRoom };
    if (w.__LC_TEST__) w.__lcRoom = liveRoom;
    bots.current = new Classmates(() => liveRoom.current);
    return () => bots.current?.stop();
  }, []);
  useEffect(() => {
    bots.current?.setCount(botCount);
    save(BOTS_KEY, String(botCount));
  }, [botCount]);
  useEffect(() => {
    voice.volume = sound ? 1 : 0;
    sfx.volume = sound ? 0.35 : 0;
    if (!sound) voice.stop();
    save(SOUND_KEY, sound ? '1' : '0');
  }, [sound]);
  // height of the answer card: the stage gets exactly the rest of the screen (no percent heights, they differ between browsers)
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const read = () => setCardH((old) => (Math.abs(old - el.offsetHeight) < 1 ? old : el.offsetHeight));
    read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [app]);

  const canFull = typeof document !== 'undefined' && !!document.fullscreenEnabled;
  const toggleFull = () => {
    const host = (wrap.current?.getRootNode() as ShadowRoot | null)?.host as HTMLElement | undefined;
    try {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      else if (host?.requestFullscreen) void host.requestFullscreen().catch(() => {});
    } catch {
      // not allowed here: the app view still fills the window
    }
  };

  const name = nickname.trim() || 'You';
  const send = (comment: string) => {
    const c = comment.trim().slice(0, 150);
    if (!c) return;
    void emitTest('chat', { username: me.username, nickname: name, comment: c, createTime: Date.now(), test: false });
  };
  const submit = () => {
    send(text);
    setText('');
    input.current?.focus();
  };
  const saveName = (n: string) => {
    setNickname(n);
    save(ME_KEY, JSON.stringify({ username: me.username, nickname: n }));
  };

  if (!app) {
    // left the game view: the game keeps running; a preview with one big button to come back
    return (
      <div ref={wrap} className="lc-game w-full">
        <FitBox dw={400} dh={PREVIEW_H}>
          <div data-back="" onClick={() => setApp(true)} className="relative h-full w-full cursor-pointer">
            <StageBox w={400} h={PREVIEW_H}>
              <GameStage game={game} />
            </StageBox>
            <div className="absolute inset-0 bg-black/25" />
            <div className="absolute inset-x-0 bottom-8 flex justify-center">
              <button className="rounded-full bg-gradient-to-b from-amber-300 to-amber-500 px-8 py-3.5 text-[20px] font-extrabold text-amber-950 shadow-[0_6px_0_#b45309] active:translate-y-[3px] active:shadow-[0_3px_0_#b45309]">▶ Back to class</button>
            </div>
          </div>
        </FitBox>
      </div>
    );
  }

  const { w: W, h: H, landscape: land } = shape;
  // keyboard open while typing an answer: only the question strip and the answer box stay, the stage zooms in on the board
  const compact = shape.kbd && focus === 'answer';
  // iPhone Safari 26: with the keyboard open its address pill floats over the bottom of the page. The quick replies stay
  // under the answer box there, so the pill covers them and not the box you type in.
  const buffer = compact && iosBar && !land;
  const cw = land ? Math.round(Math.min(400, W * 0.42)) : W;
  const sw = land ? W - cw : W;
  const sh = land ? H : Math.max(90, H - cardH);
  const scaled = Math.abs(shape.kx - 1) > 0.004 || Math.abs(shape.ky - 1) > 0.004;

  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (t.tagName !== 'INPUT') return;
    typing.current = true;
    setFocus(t === input.current ? 'answer' : 'other');
    replace();
  };
  const onBlur = () => {
    typing.current = false;
    setFocus(null);
    replace();
  };

  return (
    <div
      ref={wrap}
      className="lc-game lc-app absolute left-0 top-0 touch-manipulation overflow-hidden bg-slate-950"
      style={{ width: W, height: H, transform: scaled ? `scale(${shape.kx}, ${shape.ky})` : undefined, transformOrigin: '0 0' }}
    >
      {/* the stage gets all the room the answer card does not use */}
      <div className="absolute left-0 top-0 overflow-hidden" style={{ width: sw, height: sh }}>
        <StageBox
          w={sw}
          h={sh}
          crop={shape.kbd}
          overlay={
            compact ? undefined : (
              <div className="absolute left-2 top-2 z-[5] flex gap-1.5">
                <IconBtn onClick={() => setSound(!sound)} title={sound ? 'Mute' : 'Sound on'}>
                  {sound ? '🔊' : '🔇'}
                </IconBtn>
                <IconBtn onClick={() => setMenu(true)} title="Menu: classmates, teacher controls, voice, how to play">
                  ☰
                </IconBtn>
              </div>
            )
          }
        >
          <GameStage game={game} />
        </StageBox>
      </div>

      {/* answer card: question strip, answer box, quick replies, your name */}
      <div
        ref={card}
        data-card=""
        onFocus={onFocus}
        onBlur={onBlur}
        className={`absolute bg-slate-900 ${land ? `bottom-0 right-0 top-0 flex flex-col overflow-y-auto border-l border-slate-800 p-3 ${shape.kbd ? 'justify-start' : 'justify-end'}` : 'bottom-0 left-0 right-0 border-t border-slate-800 px-2.5 pt-2'}`}
        style={land ? { width: cw } : { paddingBottom: buffer ? 14 : 8 }}
      >
        <Strip v={v} hint={phaseHint(v)} tall={shape.kbd ? !land : land} />
        <div className="flex gap-2">
          <input
            ref={input}
            className="min-w-0 flex-1 rounded-xl bg-slate-800 px-4 py-3 text-[17px] text-white outline-none ring-1 ring-slate-600 placeholder:text-slate-500 focus:ring-2 focus:ring-amber-400"
            placeholder="Type your answer…"
            aria-label="Type your answer or a comment"
            value={text}
            maxLength={150}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="send"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit();
            }}
          />
          {/* pointerdown is cancelled so tapping Send keeps the keyboard open */}
          <button
            onPointerDown={(e) => e.preventDefault()}
            onClick={submit}
            className="shrink-0 rounded-xl bg-amber-500 px-5 text-[16px] font-bold text-slate-950 hover:bg-amber-400 active:bg-amber-600"
          >
            Send
          </button>
        </div>
        {(!compact || buffer) && (
          <div className="lc-quick -mx-1 mt-2 flex shrink-0 gap-1.5 overflow-x-auto px-1 pb-1">
            {quickReplies(v).map((q) => (
              <Quick key={q} onClick={() => send(q)}>
                {q}
              </Quick>
            ))}
            <Quick onClick={() => void emitTest('like', { username: me.username, nickname: name, likeCount: 10 })}>❤️ Like ×10</Quick>
            <Quick onClick={() => void emitTest('gift', { username: me.username, nickname: name, giftName: 'Rose', giftId: 5655, diamondCount: 1, repeatCount: 1 })}>🌹 Rose for teacher</Quick>
            <Quick onClick={() => void emitTest('follow', { username: me.username, nickname: name })}>➕ Follow</Quick>
          </div>
        )}
        {!compact && (
          <label className="mt-1.5 flex shrink-0 items-center gap-2 text-[13px] text-slate-300">
            👤 Your name
            <input
              className="w-44 min-w-0 rounded-md bg-slate-800 px-2 py-1 text-[16px] text-slate-100 outline-none ring-1 ring-slate-700 focus:ring-amber-400"
              value={nickname}
              maxLength={24}
              placeholder="You"
              autoComplete="off"
              onChange={(e) => saveName(e.target.value)}
            />
          </label>
        )}
      </div>

      {menu && (
        <MoreSheet onClose={() => setMenu(false)}>
          <div className="flex flex-wrap gap-2">
            {canFull && <Quick onClick={toggleFull}>⛶ Full screen on / off</Quick>}
            <Quick onClick={() => (setMenu(false), setApp(false))}>↩ Back to the page</Quick>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-900 p-3 text-[14px] text-slate-200 ring-1 ring-slate-700">
            <span className="font-semibold">👥 Classmates (simulated):</span>
            <input type="range" min={0} max={30} value={botCount} onChange={(e) => setBotCount(Number(e.target.value))} className="w-40 accent-amber-400" />
            <b className="w-6 text-amber-300">{botCount}</b>
            <span className="text-[12px] text-slate-400">They join, guess, play recess games and cheer. Set 0 to play alone.</span>
          </div>
          <Fold title="🎛️ Teacher controls (rounds, big shows, recess, class settings)">
            <GameControls view={v} stageCount={1} />
          </Fold>
          <Fold title="🎙️ Voice, speed & test buttons">
            <VoicePanel channelName={game.channelName} />
          </Fold>
          <HowTo />
        </MoreSheet>
      )}
    </div>
  );
}

/** ☰ menu: everything that is not needed while playing */
function MoreSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-slate-950/[0.97]">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-3 py-2.5">
        <b className="text-[16px] text-slate-100">☰ Menu</b>
        <button onClick={onClose} className="rounded-lg bg-slate-800 px-4 py-2 text-[15px] font-semibold text-slate-100 ring-1 ring-slate-700 active:bg-slate-700">
          ✕ Close
        </button>
      </div>
      <div className="lc-sheet min-h-0 flex-1 space-y-3 overflow-y-auto p-3 pb-24">{children}</div>
    </div>
  );
}

/**
 * The question in readable text right above the answer box. On a phone the stage is small and the keyboard covers
 * most of it, so the letters / sum / clue and the time left are repeated here. Fixed height (2 lines, 3 while the
 * keyboard is open or in landscape) so the stage does not jump between phases.
 */
function Strip({ v, hint, tall }: { v: ReturnType<typeof useGame>['view']; hint: string; tall: boolean }) {
  let top = hint;
  let sub = '';
  if (v) {
    const left = Math.max(0, Math.ceil((v.endsAt - Math.max(Date.now(), v.at ?? 0)) / 1000));
    const asking = (v.phase === 'question' || v.phase === 'bonus') && v.boardShown;
    const shAsk = v.phase === 'show' && v.show && v.boardShown && (v.show.step === 'mc' || v.show.step === 'code' || v.show.step === 'stake');
    if (asking) {
      const n = (v.answer || '').replace(/\s+/g, '').length;
      if (v.math) {
        top = `🧮 Type the number · ⏱ ${left}s`;
        sub = `${v.math} = ?`;
      } else if (v.slot === 'dh') {
        top = `🔍 Emoji puzzle · ${n} letters · ⏱ ${left}s`;
        sub = v.clue;
      } else {
        top = `✍️ ${v.tiles.length ? v.tiles.join(' ') + ' · ' : ''}${n} letters · ⏱ ${left}s`;
        sub = v.clue;
      }
    } else if (v.phase === 'reveal' && v.answer) {
      top = `✅ Answer: ${v.answer}`;
      sub = v.correctTop.length ? `⚡ Fastest: ${v.correctTop.map((c) => c.nickname).join(', ')}` : 'Nobody got it this time';
    } else if (shAsk && v.show) {
      top = `${hint} · ⏱ ${left}s`;
      if (v.show.step === 'mc') sub = `${v.show.question} ${v.show.opts.map((o, i) => (v.show!.removed.includes(i) ? '' : `${'ABCD'[i]}) ${o}`)).filter(Boolean).join('  ')}`;
      else if (v.show.step === 'code' && v.show.code) sub = `${v.show.code.hints.join(' · ')} · ${v.show.code.len} letters`;
    } else if (v.phase === 'vote' && v.vote) {
      sub = `1 = ${v.vote.topics[0]} · 2 = ${v.vote.topics[1]}`;
    }
  }
  return (
    <div className={`mb-2 shrink-0 overflow-hidden text-[13px] leading-[1.45em] text-slate-300 ${tall ? 'h-[4.35em]' : 'h-[2.9em]'}`}>
      <div className="truncate">{top}</div>
      {sub && <div className={`font-semibold text-amber-200 ${tall ? 'line-clamp-2' : 'truncate'}`}>{sub}</div>}
    </div>
  );
}

/** what to type right now, in one short line */
function phaseHint(v: ReturnType<typeof useGame>['view']) {
  if (!v) return 'Opening the classroom…';
  if (v.phase === 'question' || v.phase === 'bonus') {
    if (!v.boardShown) return '👂 Listen to the question first…';
    if (v.math) return '🧮 Type the number!';
    return '✍️ Type the word — fastest answer wins +10';
  }
  if (v.phase === 'team') return '🚩 Type team 1, team 2, team 3 or team 4';
  if (v.phase === 'vote') return '🗳️ Vote for the next topic: type 1 or 2';
  if (v.phase === 'recess' && v.recess) {
    const g = v.recess.game;
    if (g === 'rps') return '✊✋✌️ Type rock, paper or scissors';
    if (g === 'pick') return '⚔️ Pick a side: type 1 or 2';
    if (g === 'roll') return '🙋 Roll call: type "here"';
    if (g === 'callup') return `🎤 Pop quiz for ${v.recess.callName || 'a classmate'}`;
    if (g === 'heart' || g === 'dance') return '❤️ Tap Like to send hearts!';
  }
  if (v.phase === 'show' && v.show) {
    if (v.show.step === 'stake') return '🎲 Bet your points: type 10 or 20';
    if (v.show.step === 'code') return '🔐 Type the secret password word';
    if (v.show.step === 'mc') return '🅰️ Type A, B, C or D';
    return `🎪 ${v.show.name}`;
  }
  return '💬 Chat with the class while you wait';
}

function quickReplies(v: ReturnType<typeof useGame>['view']): string[] {
  if (!v) return [];
  if (v.phase === 'team') return ['team 1', 'team 2', 'team 3', 'team 4'];
  if (v.phase === 'vote') return ['1', '2'];
  if (v.phase === 'recess' && v.recess?.stage === 'play') {
    if (v.recess.game === 'rps') return ['rock', 'paper', 'scissors'];
    if (v.recess.game === 'pick') return ['1', '2'];
    if (v.recess.game === 'roll') return ['here'];
  }
  if (v.phase === 'show' && v.show) {
    if (v.show.step === 'mc') return ['A', 'B', 'C', 'D', ...(v.show.tag === 'final' ? ['hint'] : [])];
    if (v.show.step === 'stake') return ['10', '20'];
  }
  if (v.poll?.length) return v.poll.map((o) => o.key.toUpperCase());
  return ['report card'];
}

/** 1080x1920 stage drawn into a box of the given size */
// stage y (in 1080x1920 pixels) of the middle of the blackboard: what a player needs to see while typing
const BOARD_Y = 436;
// the bottom of the 1920 stage is the empty back row (kept free for the TikTok buttons on a live): not shown here,
// so the classroom is drawn bigger. The last row with students ends around y 1625.
const VIS_H = 1660;
// preview on the blog page after "Back to the page": 400 wide, same shape as the visible stage
const PREVIEW_H = Math.round((400 * VIS_H) / STAGE_W);

function StageBox({ children, w, h, crop, overlay }: { children: ReactNode; w: number; h: number; crop?: boolean; overlay?: ReactNode }) {
  // Whole stage normally. With the phone keyboard open the room is short and wide: the whole 9:16 stage would be a
  // tiny strip, so it fills the width instead and shows the part around the blackboard.
  const contain = Math.max(0.05, Math.min(w / STAGE_W, h / VIS_H));
  const cut = !!crop && h < VIS_H * (w / STAGE_W) * 0.9;
  const scale = cut ? w / STAGE_W : contain;
  const boxW = STAGE_W * scale;
  const boxH = cut ? h : VIS_H * scale;
  const shift = cut ? Math.min(0, Math.max(h - VIS_H * scale, h / 2 - BOARD_Y * scale)) : 0;
  return (
    <div className="flex items-center justify-center overflow-hidden" style={{ width: w, height: h }}>
      <div data-stage="" data-crop={cut ? '1' : undefined} style={{ width: boxW, height: boxH }} className="relative shrink-0 overflow-hidden">
        <div
          className="absolute left-0 top-0"
          style={{
            width: STAGE_W,
            height: STAGE_H,
            transform: `translateY(${shift}px) scale(${scale})`,
            transformOrigin: 'top left',
            background: `#c8642a url(${asset('/assets/bg/lop.webp')}) top center / 1080px auto no-repeat`,
          }}
        >
          {children}
        </div>
        {overlay}
      </div>
    </div>
  );
}

function VoicePanel({ channelName }: { channelName: string }) {
  const [list, setList] = useState(() => englishVoices());
  const [f, setF] = useState(() => chosenVoice('f'));
  const [m, setM] = useState(() => chosenVoice('m'));
  const [say, setSay] = useState('');
  const [chan, setChan] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const load = () => setList(englishVoices());
    load();
    const t = setInterval(load, 1500);
    setTimeout(() => clearInterval(t), 10_000);
    window.speechSynthesis?.addEventListener?.('voiceschanged', load);
    return () => {
      clearInterval(t);
      window.speechSynthesis?.removeEventListener?.('voiceschanged', load);
    };
  }, []);
  const fake = () => {
    const names = ['Emma Stone', 'Noah', 'Lily 🌸', 'Jayden', 'Sophie', 'Marco', 'kim_99', 'Aisha'];
    const nickname = names[Math.floor(Math.random() * names.length)];
    return { nickname, username: `test-${nickname.toLowerCase().replace(/[^a-z0-9]/g, '')}` };
  };
  const sel = 'w-full rounded-lg bg-slate-900 px-3 py-2 text-sm text-slate-100 ring-1 ring-slate-700';
  return (
    <div className="space-y-3 text-sm text-slate-200">
      {!speechAvailable() && (
        <div className="rounded-lg bg-amber-500/15 p-2 text-amber-200 ring-1 ring-amber-500/30">
          This browser has no text-to-speech voice yet. The game still runs (silently on a timer). Chrome, Edge and Safari have built-in English voices.
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <label>
          👩‍🏫 Female teacher voice
          <select className={sel} value={f} onChange={(e) => (setF(e.target.value), chooseVoice('f', e.target.value))}>
            <option value="">Automatic</option>
            {list.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name} ({x.lang})
              </option>
            ))}
          </select>
        </label>
        <label>
          👨‍🏫 Male teacher voice
          <select className={sel} value={m} onChange={(e) => (setM(e.target.value), chooseVoice('m', e.target.value))}>
            <option value="">Automatic</option>
            {list.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name} ({x.lang})
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        Speed:
        {['0.85', '1', '1.15', '1.3'].map((r) => (
          <Quick key={r} onClick={() => (voice.rate = Number(r), void sendControl('setRate', r))}>
            {r}×
          </Quick>
        ))}
      </div>
      <div className="flex gap-2">
        <input className="min-w-0 flex-1 rounded-lg bg-slate-800 px-3 py-2" placeholder="Type a line for the teacher to read now…" value={say} onChange={(e) => setSay(e.target.value)} />
        <Quick onClick={() => say.trim() && (void sendControl('speak', say), setSay(''))}>📢 Read it</Quick>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        Class name: <b className="text-amber-300">{channelName}</b>
        <input className="min-w-0 flex-1 rounded-lg bg-slate-800 px-3 py-2" placeholder="New class name on the sign…" maxLength={40} value={chan} onChange={(e) => setChan(e.target.value)} />
        <Quick
          onClick={async () => {
            if (!chan.trim()) return;
            const r = await sendControl('setName', chan);
            setMsg(r.success ? 'Class name saved' : r.error);
            setChan('');
          }}
        >
          Save
        </Quick>
      </div>
      <div>
        <div className="mb-1 text-slate-400">Test events (as if a viewer did it):</div>
        <div className="flex flex-wrap gap-1.5">
          <Quick onClick={() => void emitTest('chat', { ...fake(), comment: 'join class' })}>✋ "join class"</Quick>
          <Quick onClick={() => void emitTest('chat', { ...fake(), comment: 'love this live!' })}>💬 Comment</Quick>
          <Quick onClick={() => void emitTest('chat', { ...fake(), comment: "it's my birthday today" })}>🎂 Birthday comment</Quick>
          <Quick onClick={() => void emitTest('gift', { ...fake(), giftName: 'Rose', giftId: 5655, diamondCount: 1, repeatCount: 5 })}>🌹 5 roses</Quick>
          <Quick onClick={() => void emitTest('gift', { ...fake(), giftName: 'Lion', giftId: 6369, diamondCount: 29999, repeatCount: 1 })}>🦁 Big gift</Quick>
          <Quick onClick={() => void emitTest('follow', fake())}>➕ Follow</Quick>
          <Quick onClick={() => void emitTest('like', { ...fake(), likeCount: 100 })}>❤️ 100 hearts</Quick>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Quick
          onClick={() => {
            void sendControl('reset');
            setMsg('Restarted the class');
          }}
        >
          🔄 Restart class
        </Quick>
        <Quick
          onClick={() => {
            if (window.confirm('Forget all scores, report cards and asked questions saved on this device?')) {
              clearBook();
              setMsg('Saved data cleared');
            }
          }}
        >
          🧹 Clear saved scores
        </Quick>
        {msg && <span className="text-amber-300">{msg}</span>}
      </div>
    </div>
  );
}

function HowTo() {
  return (
    <div className="rounded-2xl bg-slate-900 p-4 text-[13px] leading-relaxed text-slate-300 ring-1 ring-slate-700">
      <div className="mb-1 text-[15px] font-bold text-amber-300">How to play</div>
      <ul className="list-disc space-y-0.5 pl-5">
        <li>Type anything to join the class and get a seat. Top scores sit in the front row.</li>
        <li>Each class has 20 questions: scrambled words, emoji puzzles, mental math, spelling, riddles and history. Question 20 is golden (double points).</li>
        <li>Answers count only after the teacher finishes reading. Fastest 5: +10 / +7 / +5 / +3 / +3, everyone else correct: +1.</li>
        <li>Recess games: rock-paper-scissors, roll call ("here"), pick a side (1 / 2), pop quiz, heart challenge and dance time.</li>
        <li>Every few classes: the big shows <b>Road to Everest</b> and <b>Golden Bell</b> — answer A, B, C or D.</li>
        <li>Type <b>report card</b> any time to hear your lifetime grade and badges (saved on this device).</li>
      </ul>
      <div className="mt-2 text-slate-500">LIVE-CLASS classroom game show · English single-file edition.</div>
    </div>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="rounded-2xl bg-slate-900 p-3 ring-1 ring-slate-700">
      <summary className="cursor-pointer select-none text-[15px] font-semibold text-slate-100">{title}</summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
function Quick({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="shrink-0 whitespace-nowrap rounded-lg bg-slate-800 px-3 py-1.5 text-[13px] font-medium text-slate-100 ring-1 ring-slate-700 hover:bg-slate-700 active:bg-slate-600">
      {children}
    </button>
  );
}
function IconBtn({ children, onClick, title }: { children: ReactNode; onClick: () => void; title: string }) {
  return (
    <button onClick={onClick} title={title} aria-label={title} className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-[18px] text-white ring-1 ring-white/25 backdrop-blur hover:bg-black/75">
      {children}
    </button>
  );
}
