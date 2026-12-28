# One finished scene

A lesson in arithmetic and nothing else. It shows how a table of positions, a camera and a pointer fit together so that everything lands. It is deliberately plain: your scene should be far more ambitious than this. The product, a tea timer called Steep, is made up. Nothing about its staging, layout, pace or idea is a model to follow.

## Its line in the plan

```json
{"title":"Pick a tea","idea":"Choosing the tea sets the time","shot":"Medium to close: the 760px timer fills the frame at zoom 1.5 while the menu is open, then the camera drops back to 1.25 and lifts the card so the headline fits under it","beats":["0.0 the timer, 760 by 560, alone in the middle, showing Green tea and 2:00","0.15 the camera pushes to 1.5 on (960, 520), done at 0.85","0.9 the pointer presses the tea field at (1180, 356); at 1.0 the menu opens under it, three rows, 0.045s apart","1.35 the pointer goes down to Oolong at (1120, 566), the highlight goes with it","1.75 it presses; the menu folds away, Green tea rolls up and Oolong rolls in","1.95 the 2 rolls up, a 4 rolls in, while the camera drops back to 1.25","2.5 the headline rises under the card, word by word","3.0 everything rests"],"enter":"The timer card, left 580, top 260, 760 by 560, white, radius 56, on the plain light backdrop. Nothing else.","leave":"The card at zoom 1.25, its middle at (960, 440), showing Oolong and 4:00. The headline under it, middle at y 905.","words":{"headline":"Pick a tea. *Time is set.*"},"pics":{},"parts":["timer","teas"],"duration":3.8,"tone":"light","out":{"type":"cut","duration":0}}
```

## The parts it uses

```
@@css
.timer{position:relative;width:760px;height:560px;border-radius:56px;background:#fff;color:#1d2a22;box-shadow:0 0 0 2px rgba(29,42,34,.07),0 10px 24px rgba(29,42,34,.07),0 50px 110px rgba(29,42,34,.13);font-family:ui-rounded,system-ui}
.timer-field{position:absolute;left:48px;top:48px;width:664px;height:96px;border-radius:30px;background:#eef4ef;overflow:hidden}
.timer-tea{position:absolute;left:36px;top:0;font-size:40px;line-height:96px;font-weight:600}
.timer-next{opacity:0}
.timer-chev{position:absolute;right:34px;top:34px;width:28px;height:28px}
.timer-time{position:absolute;left:0;right:0;top:190px;text-align:center;font-size:190px;line-height:200px;font-weight:700;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.timer-slot{position:relative;display:inline-block}
.timer-min{display:inline-block}
.timer-min2{position:absolute;left:0;top:0;opacity:0}
.timer-start{position:absolute;left:48px;right:48px;bottom:48px;height:96px;border-radius:30px;background:#2f7d4f;color:#fff;font-size:38px;font-weight:600;line-height:96px;text-align:center}
.teas{position:relative;width:664px;height:300px;padding:12px;border-radius:36px;background:#fff;color:#1d2a22;box-shadow:0 0 0 2px rgba(29,42,34,.08),0 40px 90px rgba(29,42,34,.24);font-family:ui-rounded,system-ui}
.teas-light{position:absolute;left:12px;top:12px;width:640px;height:92px;border-radius:26px;background:#e2efe5}
.teas-row{position:relative;height:92px;padding:0 24px;display:flex;align-items:center;justify-content:space-between;font-size:38px;font-weight:600}
.teas-row small{font-size:34px;font-weight:500;color:#66776c}
@@part timer
<!-- timer-field, timer-tea, timer-next, timer-chev, timer-time, timer-min, timer-min2, timer-start -->
<div class="timer"><div class="timer-field"><div class="timer-tea timer-now">{{tea}}</div><div class="timer-tea timer-next">{{next}}</div><svg class="timer-chev" viewBox="0 0 24 24" fill="none" stroke="#66776c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l7 7 7-7"/></svg></div><div class="timer-time"><span class="timer-slot"><span class="timer-min">2</span><span class="timer-min2">4</span></span>:00</div><div class="timer-start">Start</div></div>
@@part teas
<!-- teas-light, teas-row -->
<div class="teas"><i class="teas-light"></i><div class="teas-row" style="--i:0"><span>Green tea</span><small>2 min</small></div><div class="teas-row" style="--i:1"><span>Oolong</span><small>4 min</small></div><div class="teas-row" style="--i:2"><span>Black tea</span><small>5 min</small></div></div>
@@words
{"tea":"Green tea","next":"Oolong"}
@@pics
{}
```

## The scene

The table, made before the code:

| Element | Left, top, size | Moves |
|---|---|---|
| timer | 580, 260, 760 by 560 | never; the camera does |
| its field | 628, 308, 664 by 96, middle at y 356 | pressed at 0.9 |
| teas | 628, 416, 664 by 300; rows at y 428, 520, 612 | opens 1.0, folds 1.85 |
| pointer | rests at 1500, 900; then 1180, 356; then 1120, 566 | presses 0.9 and 1.75 |
| camera | (960, 540) z 1; (960, 520) z 1.5; (960, 620) z 1.25 | 0.15 to 0.85, 1.95 to 2.65 |
| headline | top 850, one line of 96px | words from 2.5 |

The camera's numbers: 960 - 960 * 1.5 = -480 and 540 - 520 * 1.5 = -240. Then 960 - 960 * 1.25 = -240 and 540 - 620 * 1.25 = -235, which puts the card's middle at 440 and its bottom edge at 790, 60px above the headline.

```
@@html
<div class="cam">
  <part name="timer" class="card"></part>
  <part name="teas" class="menu"></part>
  <i class="ptr" data-cursor></i>
</div>
<h1 class="head" data-split="words">{{headline}}</h1>
@@css
.cam{position:absolute;inset:0;transform-origin:0 0;animation:cam 3.8s both}
@keyframes cam{0%,4%{transform:translate(0px,0px) scale(1);animation-timing-function:cubic-bezier(.65,0,.2,1)}22.4%,51.3%{transform:translate(-480px,-240px) scale(1.5);animation-timing-function:cubic-bezier(.65,0,.2,1)}69.7%,100%{transform:translate(-240px,-235px) scale(1.25)}}
.card{position:absolute;left:580px;top:260px}
.card .timer-field{animation:press .22s ease-in-out .9s}
.card .timer-chev{animation:turn .3s cubic-bezier(.16,1,.3,1) 1s both,back .25s cubic-bezier(.16,1,.3,1) 1.85s forwards}
.card .timer-now{animation:rollout .2s cubic-bezier(.5,0,.9,.4) 1.88s forwards}
.card .timer-next{animation:rollin .42s cubic-bezier(.16,1,.3,1) 1.98s both}
.card .timer-min{animation:minout .2s cubic-bezier(.5,0,.9,.4) 1.98s forwards}
.card .timer-min2{animation:minin .5s cubic-bezier(.34,1.4,.64,1) 2.1s both}
.menu{position:absolute;left:628px;top:416px;transform-origin:50% 0;animation:open .34s cubic-bezier(.16,1,.3,1) 1s both,fold .2s cubic-bezier(.5,0,.9,.4) 1.85s forwards}
.menu .teas-row{animation:row .4s cubic-bezier(.16,1,.3,1) calc(1.05s + var(--i)*.045s) both}
.menu .teas-light{animation:light .34s cubic-bezier(.3,.7,.2,1) 1.36s both}
.ptr{left:1500px;top:900px;animation:one .55s cubic-bezier(.3,.7,.2,1) .25s both,two .34s cubic-bezier(.3,.7,.2,1) 1.3s forwards,tap .22s ease-in-out .9s,tap2 .22s ease-in-out 1.75s,off .3s ease-in 2.05s forwards}
.head{position:absolute;left:90px;right:90px;top:850px;text-align:center;font-size:96px}
.head .u{animation:up .7s cubic-bezier(.16,1,.3,1) calc(2.5s + var(--i)*.06s) both}
@keyframes press{50%{scale:.97}}
@keyframes turn{from{rotate:0deg}to{rotate:180deg}}
@keyframes back{to{rotate:360deg}}
@keyframes rollout{to{translate:0 -40px;opacity:0}}
@keyframes rollin{from{translate:0 44px;opacity:0}to{translate:0 0;opacity:1}}
@keyframes minout{to{translate:0 -90px;opacity:0}}
@keyframes minin{from{translate:0 100px;opacity:0}to{translate:0 0;opacity:1}}
@keyframes open{from{opacity:0;transform:translateY(-14px) scale(.96)}to{opacity:1;transform:none}}
@keyframes fold{to{opacity:0;transform:translateY(-10px) scale(.97)}}
@keyframes row{from{opacity:0;translate:0 -12px}to{opacity:1;translate:0 0}}
@keyframes light{from{translate:0 0}to{translate:0 92px}}
@keyframes one{from{left:1500px;top:900px}to{left:1180px;top:356px}}
@keyframes two{to{left:1120px;top:566px}}
@keyframes tap{50%{scale:.88}}
@keyframes tap2{50%{scale:.88}}
@keyframes off{to{opacity:0}}
@keyframes up{from{opacity:0;translate:0 60px}to{opacity:1;translate:0 0}}
@@words
{"headline":"Pick a tea. *Time is set.*"}
@@pics
{}
@@cues
[{"t":0.15,"kind":"slide","gain":0.3},{"t":0.9,"kind":"click","gain":0.7},{"t":1.02,"kind":"pop","gain":0.4},{"t":1.75,"kind":"click","gain":0.7},{"t":1.98,"kind":"rise","gain":0.4},{"t":2.55,"kind":"chime","gain":0.4}]
```

The name and the minutes each exist twice in the part, the second one hidden, because a scene can move what is there but cannot write new text into it. That is what a state in a part is for.
