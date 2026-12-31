// iPhone only: get Safari's address bar out of the way. iPhones have no full-screen command, but Safari puts its bars
// away when the page scrolls. So here the page is taller than the screen (the game itself stays put), and if the bars are
// still up with the phone on its side, a card asks for one swipe. It never shows during a race.
// Only 200px taller: while a longer page glides on after the swipe, Safari ignores taps.
if (/iPhone|iPod/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) {
  const root = document.documentElement, panel = document.querySelector('#panel'), css = document.createElement('style'), card = document.createElement('div'); let no = false;
  css.textContent = `html.tall,html.tall body{height:auto;overflow:visible;overscroll-behavior:none}html.tall body{min-height:calc(100vh + 200px)}html.tall #panel{overscroll-behavior:contain}html.tall #pad button{touch-action:none}
#swipe{position:fixed;inset:0;z-index:20;display:grid;place-content:center;justify-items:center;gap:10px;text-align:center;background:#000c;color:#fff;font-weight:700;font-size:24px;touch-action:pan-y}#swipe[hidden]{display:none}#swipe i{font:900 54px/1 system-ui;animation:swipe 1.1s ease-in-out infinite alternate}#swipe button{margin-top:10px;border:0;border-radius:10px;padding:10px 18px;background:#fff3;font-size:16px;font-weight:600}@keyframes swipe{from{transform:translateY(12px)}to{transform:translateY(-12px)}}`;
  document.head.append(css); root.classList.add('tall'); card.id = 'swipe'; card.hidden = true; card.innerHTML = '<i>↑</i><span>Swipe up for full screen</span><button>Not now</button>'; document.body.append(card);
  const bars = () => innerWidth > innerHeight && innerHeight < Math.min(screen.width, screen.height) - 24, typing = () => document.activeElement?.tagName === 'INPUT';
  const look = () => { const b = document.body.classList; card.hidden = no || !bars() || typing() || b.contains('playing') && panel.hidden || b.contains('loading'); };
  card.querySelector('button').onclick = () => { no = true; look(); }; addEventListener('resize', look); setInterval(look, 400);
  // once the bars are away, a swipe on a menu that has nothing to scroll must not bring them back
  panel.addEventListener('touchmove', (e) => { if (!bars() && panel.scrollHeight <= panel.clientHeight && e.cancelable) e.preventDefault(); }, { passive: false });
}
