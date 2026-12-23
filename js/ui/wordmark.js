// The title lettering. Its outlines were drawn for this game (the letters come from the display face, the two spires do not)
// and are painted here on the game's own pixel grid: bone, lit from wherever the Eye is, going dark toward the claws.

const W = 1000, H = 744;                                           // the outlines' own units
export const MARK_TALL = (H + 14) / W;                             // how high it stands for its width
const TOP = 238, MID = 455, BASE = 710;                            // where the letters of the first line begin, where they stand, and where the second line stands
const SPIRE = 'M937 312C938 306 941 289 943 277C945 266 947 254 948 243C950 231 951 220 952 208C953 197 954 185 955 174C955 162 956 150 956 139C956 127 957 116 957 104C957 93 957 81 957 69C958 58 958 46 958 35C958 23 958 6 959 0L960 0C959 6 959 23 959 35C959 46 959 58 960 69C960 81 960 92 961 104C962 116 963 127 963 139C964 150 965 162 966 173C967 185 968 197 969 208C970 220 971 232 972 243C973 255 974 266 976 278C977 290 979 307 979 313Z';
const LINES = ['M4 458C23 452 30 439 32 418C33 385 32 352 32 326C32 321 31 309 31 300C31 292 31 283 31 275C31 266 31 257 32 249C32 240 33 232 34 223C34 215 35 206 36 198C37 189 38 181 39 172C40 164 41 156 42 148C43 139 44 131 45 123C45 115 46 105 46 100C46 94 46 94 45 92C44 90 42 88 41 86C39 84 37 83 36 82C34 81 32 81 30 80C28 80 26 80 25 80C23 81 22 81 20 82C19 83 18 84 17 85C16 86 16 87 15 88C15 89 15 90 15 92C14 93 15 94 15 94C15 96 16 96 16 97C17 98 18 98 18 99C19 99 20 100 20 100C21 100 22 100 22 100C23 100 24 100 24 99C25 99 25 99 26 98C26 98 26 97 27 97C27 96 27 96 27 95C27 95 27 94 27 94C27 94 27 93 26 93C26 92 26 92 26 92C25 92 25 92 24 92C24 91 23 92 23 92L23 88C23 88 24 88 25 88C25 88 26 88 27 88C28 88 29 89 30 90C30 90 31 91 32 92C32 92 33 94 33 95C33 96 33 97 33 98C33 100 32 101 32 102C31 103 30 105 29 106C28 107 27 108 25 108C24 109 22 110 20 110C18 110 16 109 14 109C12 108 10 107 8 106C6 104 5 103 4 100C2 98 1 96 1 93C0 91 0 88 0 85C1 82 2 79 3 76C5 73 7 70 10 68C12 66 16 64 19 63C23 61 27 60 31 60C35 60 40 61 44 63C48 64 52 66 56 70C60 73 63 77 66 81C68 86 71 90 72 98C72 105 72 116 71 124C71 133 71 141 70 150C70 158 69 167 69 175C68 184 68 192 67 200C67 208 66 217 66 225C66 233 66 241 66 250C66 258 66 266 67 274C67 282 68 290 68 298C69 307 70 319 71 323C71 352 70 385 71 418C72 438 80 451 92 458ZM238 280L259 455L226 459Q224 451 223 438Q222 424 221 408Q220 393 218 379Q216 365 214 357Q209 362 205 373Q201 384 198 398Q194 411 191 424Q188 436 184 445Q182 453 179 452Q178 452 177 451Q176 451 175 447Q174 444 173 440Q172 436 172 435Q171 432 168 423Q165 414 161 403Q157 392 153 381Q149 371 146 363Q143 356 142 355Q140 361 139 372Q137 383 136 397Q134 410 133 422Q132 435 131 444Q130 453 128 454Q123 461 114 469Q104 477 93 484Q83 492 76 498Q78 486 84 475Q90 464 95 452Q96 447 99 436Q101 425 104 409Q106 394 108 377Q111 360 113 345Q115 330 116 318Q116 307 116 302Q116 300 113 296Q111 292 108 288Q106 283 105 281L155 280L178 363Q180 361 182 355Q184 348 187 340Q190 331 192 322Q195 313 196 306Q197 299 196 296Q196 296 193 293Q191 290 188 287Q186 284 185 282ZM360 382Q339 382 328 385Q317 388 313 392Q309 397 309 404Q310 410 312 418Q314 426 315 434Q316 442 314 451Q312 455 309 462Q305 469 300 477Q295 485 291 493Q286 500 284 504Q279 495 279 478Q278 462 280 441Q281 420 282 397Q283 374 282 352Q281 330 276 312Q271 295 259 284Q272 281 289 280Q306 279 324 280Q342 282 356 288Q371 295 379 307Q386 320 382 340Q381 347 376 355Q371 364 366 371Q361 378 360 382ZM337 307L313 308L313 361Q334 361 344 353Q354 345 353 332Q351 320 337 307ZM501 260L480 312L434 308Q427 312 426 320Q425 327 426 336Q426 345 426 353Q439 352 444 352Q450 352 452 351Q455 350 457 348Q459 346 463 342Q467 339 477 333Q468 354 463 365Q458 375 454 379Q450 382 447 382Q444 381 441 379Q438 378 434 378Q431 378 425 384L424 422Q426 427 432 429Q438 430 446 430Q453 430 459 430L498 398Q499 411 495 422Q492 432 488 441Q484 450 485 458Q479 458 466 458Q453 459 437 459Q420 460 405 460Q389 460 377 459Q366 458 361 457Q368 453 373 452Q378 451 383 448Q388 445 392 437Q394 432 395 422Q396 411 396 398Q395 385 395 372Q394 359 393 348Q392 337 392 331Q392 328 392 322Q393 316 393 310Q394 304 392 302Q388 298 385 296Q381 294 377 292Q374 290 373 286Q389 282 403 282Q416 282 428 284Q439 285 450 284Q461 283 474 278Q486 273 501 260ZM593 381Q604 400 612 417Q619 434 625 447Q631 460 637 468Q640 474 637 475Q634 476 627 474Q620 471 613 468Q605 464 599 460Q593 457 592 455Q590 453 589 446Q588 439 586 436Q576 410 564 385L549 384Q549 388 549 399Q548 410 548 422Q548 434 549 444Q550 454 551 457Q536 456 524 457Q513 457 499 452Q503 450 507 447Q512 445 514 442Q516 438 517 426Q518 414 519 398Q519 382 518 364Q516 346 514 330Q512 313 508 300Q505 288 500 282Q518 279 537 279Q556 279 573 282Q590 286 602 294Q614 301 619 313Q624 325 618 342Q612 359 593 381ZM548 308Q549 316 548 326Q547 335 547 344Q548 353 552 361L574 360Q581 352 584 346Q586 340 586 333Q586 327 585 316Q577 312 572 309Q568 307 563 307Q558 306 548 308ZM679 281L680 450L649 452Q645 436 645 418Q646 401 647 382Q649 364 649 346Q649 328 644 311Q639 295 626 282ZM819 280Q816 289 816 304Q815 318 816 335Q816 352 816 370Q816 387 814 403Q812 419 806 432Q799 444 787 451Q775 458 755 456Q738 455 729 447Q719 438 715 426Q711 412 710 396Q709 380 709 363Q709 346 708 331Q708 315 704 302Q700 290 691 282L741 283Q741 290 740 302Q740 315 739 331Q738 347 738 364Q738 380 740 394Q741 409 745 418Q749 427 755 428Q766 431 773 422Q779 414 782 400Q786 385 787 367Q788 349 788 332Q787 315 786 301Q785 288 784 282ZM979 280L1000 455L967 459Q965 451 964 438Q963 424 962 408Q961 393 960 379Q958 365 955 357Q951 362 947 373Q943 384 939 398Q935 411 932 424Q929 436 926 445Q923 453 920 452Q919 452 918 451Q918 451 917 447Q916 444 915 440Q914 436 914 435Q912 432 909 423Q906 414 902 403Q898 392 895 381Q891 371 888 363Q884 356 884 355Q882 361 880 372Q879 383 877 397Q876 410 875 422Q874 435 872 444Q871 453 870 454Q865 461 855 469Q845 477 835 484Q824 492 817 498Q819 486 825 475Q832 464 836 452Q838 447 840 436Q842 425 845 409Q848 394 850 377Q852 360 854 345Q856 330 857 318Q858 307 857 302Q857 300 855 296Q852 292 850 288Q847 283 846 281L896 280L920 363Q921 361 924 355Q926 348 929 340Q932 331 934 322Q936 313 937 306Q938 299 938 296Q937 296 935 293Q932 290 930 287Q928 284 926 282Z',
  'M86 581L90 547Q83 540 77 538Q71 536 62 539Q48 554 42 573Q35 592 35 611Q35 630 40 646Q45 662 53 672Q61 682 70 683Q80 685 90 674Q101 664 110 639L68 640Q70 633 71 630Q71 627 71 624Q70 621 67 616Q78 612 90 612Q103 613 116 614Q129 615 140 614Q139 617 138 626Q137 636 136 649Q136 662 136 674Q136 687 136 697Q136 706 137 709Q127 711 123 716Q118 720 115 726Q113 733 108 741L108 690Q90 707 75 711Q60 716 48 710Q36 705 26 693Q17 681 11 664Q5 647 2 629Q0 615 2 603Q3 591 5 577Q9 554 18 539Q26 525 37 518Q49 512 61 511Q74 510 85 513Q97 516 106 521Q116 527 121 533Q127 539 126 543Q126 545 121 550Q116 556 109 562Q102 568 96 574Q89 579 86 581ZM190 680Q201 690 210 690Q218 689 226 684Q234 678 240 670Q247 663 252 658L240 711L148 709Q160 697 163 684Q166 672 165 660Q163 647 161 635Q158 622 159 610Q159 606 161 601Q162 596 163 591Q164 585 162 577Q160 570 155 564Q151 558 147 552Q149 552 155 552Q162 551 170 550Q177 550 183 550Q189 550 191 551Q191 551 191 555Q191 559 191 564Q191 569 191 572Q190 599 190 626Q191 652 190 680ZM311 552Q316 557 318 567Q320 577 321 584Q325 603 332 625Q338 648 345 670Q352 693 358 713L327 711L315 664L287 665Q286 670 284 678Q282 685 280 693Q279 701 277 706Q277 708 272 712Q267 716 260 721Q254 726 247 730Q240 735 236 738Q231 740 231 740Q227 740 228 736Q229 732 233 725Q236 719 240 713Q244 707 246 702Q249 698 253 686Q257 675 261 660Q265 644 269 628Q273 612 274 597Q276 582 274 572Q272 561 266 557ZM301 601Q297 610 295 622Q293 633 296 643L310 642ZM467 596Q468 608 468 623Q469 638 468 652Q467 667 461 680Q456 692 444 701Q432 709 412 712Q402 713 391 712Q379 712 368 711Q357 711 349 712Q354 706 358 704Q362 702 366 701Q369 699 371 696Q373 692 373 684Q372 676 371 668Q370 661 370 658Q370 654 371 645Q372 636 372 626Q373 615 373 604Q373 593 373 584Q373 576 371 572Q370 572 366 568Q362 564 357 561Q352 557 350 555Q361 554 374 554Q387 553 400 554Q413 556 425 560Q437 564 445 572Q450 576 452 579Q453 583 456 587Q459 591 467 596ZM407 580Q403 580 401 584Q400 588 400 592Q400 601 398 614Q395 627 393 640Q390 653 390 664Q389 675 393 682Q397 689 406 689Q413 689 419 684Q425 678 429 671Q434 663 437 655Q439 647 439 642Q439 634 438 624Q436 614 432 604Q429 594 423 587Q416 580 407 580ZM521 552L521 706L494 708Q490 694 490 677Q491 661 492 644Q493 627 493 611Q493 594 489 580Q484 565 473 553ZM602 552Q607 557 609 567Q610 577 612 584Q616 603 623 625Q629 648 636 670Q643 693 648 713L618 711L606 664L578 665Q576 670 575 678Q573 685 571 693Q570 701 568 706Q568 708 563 712Q558 716 551 721Q544 726 538 730Q531 735 526 738Q522 740 522 740Q518 740 519 736Q520 732 524 725Q527 719 531 713Q535 707 537 702Q540 698 544 686Q548 675 552 660Q556 644 560 628Q564 612 565 597Q566 582 565 572Q563 561 557 557ZM592 601Q588 610 586 622Q584 633 586 643L601 642ZM734 550Q740 559 745 568Q750 578 751 588Q743 585 739 582Q735 580 732 578Q730 576 727 575Q724 574 718 574Q713 574 701 576Q700 594 702 615Q703 636 703 656Q704 676 703 691Q703 693 703 697Q703 701 703 705Q703 709 703 709Q702 713 698 713Q693 713 692 714Q689 717 685 722Q682 728 679 734Q676 740 674 744Q673 734 673 719Q673 704 674 686Q675 667 676 649Q677 630 677 615Q678 599 677 589Q677 578 675 577Q674 576 669 576Q664 576 658 576Q653 576 651 576Q643 577 640 578Q637 579 634 582Q632 585 628 592Q626 587 628 578Q630 570 634 562Q638 553 641 550Q644 551 653 552Q662 552 675 552Q687 552 699 552Q711 552 721 551Q730 551 734 550ZM863 625Q863 640 860 655Q857 671 849 684Q842 698 830 706Q819 714 802 714Q788 714 777 707Q766 700 759 688Q752 676 749 663Q745 650 745 638Q745 624 748 609Q750 593 757 579Q763 564 774 555Q785 546 802 546Q817 546 829 553Q840 561 848 572Q856 584 860 598Q863 612 863 625ZM790 577Q780 594 776 614Q772 634 776 653Q780 672 796 688Q810 687 818 677Q827 667 831 652Q834 638 833 622Q832 607 827 595Q821 582 812 577Q803 572 790 577ZM957 643Q967 661 974 676Q981 691 986 703Q991 715 997 723Q1000 728 997 729Q994 730 988 727Q982 725 975 722Q968 719 963 715Q957 712 956 710Q954 708 953 702Q952 696 951 693Q941 670 930 646L917 646Q917 650 917 660Q916 669 916 680Q916 691 917 700Q918 709 919 712Q905 711 895 712Q884 712 872 708Q875 705 879 704Q883 702 885 699Q887 695 888 684Q889 674 889 659Q890 644 888 628Q887 612 885 596Q883 581 880 570Q877 558 873 553Q889 550 906 550Q923 550 939 553Q954 557 965 564Q977 570 981 581Q985 592 980 608Q974 623 957 643ZM916 577Q917 584 916 593Q915 601 916 609Q916 618 920 624L940 624Q946 617 948 611Q951 606 951 600Q951 594 949 584Q942 580 938 578Q934 576 930 575Q925 575 916 577Z'];
const LENS = { x: 500, y: 122, w: 372, h: 168 };                // the Eye between the spires, where the picture behind has none

const RAMP = { colour: ['#1d1230', '#46325a', '#7c6272', '#b39c8c', '#e2cfa8', '#fff4d6'], mono: ['#17171a', '#3b3b40', '#6e6e74', '#a4a4a9', '#d6d6d9', '#ffffff'] };
const GAZE = { colour: ['#07050f', '#26336e', '#a9bcf2', '#fbf6ee', '#b9a9c4', '#4a4270', '#6f86cf'], mono: ['#050506', '#2c2c30', '#b4b4b9', '#ffffff', '#a4a4a9', '#46464c', '#7c7c82'] };
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const bayer = (x, y) => { const a = x & 1, b = y & 1, c = (x >> 1) & 1, d = (y >> 1) & 1; return (4 * (2 * a + 3 * b - 4 * a * b) + (2 * c + 3 * d - 4 * c * d) + 0.5) / 16; };
let paths = null;

// width: how wide it may be, in CSS pixels. cell: screen pixels to one of the picture's (1: no pixels, drawn smooth).
// light: where the light is, in widths of the lettering from its top left corner. eye: { x, y, open } or null
// Gives back look(eye): the Eye alone, painted again.
export function paintWordmark(cv, { width, cell = 2, dpr = 1, mono = false, light = [1.3, 0.05], eye = null }) {
  paths = paths || [SPIRE, ...LINES].map((d) => new Path2D(d));
  const smooth = cell <= 1, pad = smooth ? Math.ceil(3 * dpr) : 2, w = Math.max(40, Math.floor((width * dpr) / cell)), k = (w - pad * 2) / W, h = Math.ceil(H * k) + pad * 2 + (smooth ? 2 : 1);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  cv.style.width = (w * cell) / dpr + 'px'; cv.style.height = (h * cell) / dpr + 'px'; cv.style.imageRendering = smooth ? 'auto' : 'pixelated';
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
  c.setTransform(k, 0, 0, k, pad, pad); c.fillStyle = '#fff';
  for (const p of paths) c.fill(p);
  c.setTransform(1, 0, 0, 1, 0, 0);
  const img = c.getImageData(0, 0, w, h), px = img.data, on = new Float32Array(w * h);
  for (let i = 0; i < on.length; i++) { const a = px[i * 4 + 3] / 255; on[i] = smooth ? a : a >= 0.46 ? 1 : 0; }
  const ramp = RAMP[mono ? 'mono' : 'colour'].map(rgb), n = ramp.length - 1, e = smooth ? Math.max(1, Math.round(1.4 * dpr)) : 1, r = smooth ? pad : 1;
  const far = Math.max(...[[0, 0], [1, 0], [0, H / W], [1, H / W]].map(([x, y]) => Math.hypot(light[0] - x, light[1] - y))), near = Math.hypot(Math.max(0, light[0] - 1, -light[0]), Math.max(0, light[1] - H / W, -light[1]));
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : on[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = on[i], o = i * 4;
    if (a > 0) {
      const u = (x - pad) / k / W, v = (y - pad) / k, dx = light[0] - u, dy = light[1] - v / W, d = Math.hypot(dx, dy) || 1, ex = Math.round((dx / d) * 1.3) * e, ey = Math.round((dy / d) * 1.3) * e;
      const foot = v < MID ? Math.max(0, (v - TOP * 0.5) / (MID - TOP * 0.5)) : (v - MID) / (BASE - MID);      // down each line the bone goes darker
      let t = 0.97 - 0.34 * ((d - near) / (far - near)) - 0.27 * foot * foot;
      if (at(x + ex, y + ey) < 0.5) t += 0.3; else if (at(x - ex, y - ey) < 0.5) t -= 0.26;                 // an edge toward the light, and one away from it
      t = Math.min(1, Math.max(0.12, t)) * n;
      let q = t;
      if (!smooth) q = Math.floor(t + 0.5 + (bayer(x, y) - 0.5) * 0.55);
      q = Math.min(n, Math.max(0, q));
      const lo = ramp[Math.floor(q)], hi = ramp[Math.min(n, Math.floor(q) + 1)], f = q - Math.floor(q);
      for (let j = 0; j < 3; j++) px[o + j] = (lo[j] + (hi[j] - lo[j]) * f) * a + 7 * (1 - a);
      px[o + 3] = 255 * Math.max(a, 0.86);
      if (a < 1) px[o + 3] = 255 * Math.max(a, 0.86);
    } else {                                                    // a dark line round it all, and the letters' own shadow under them
      let m = 0;
      for (let q = -r; q <= r && m < 1; q++) for (let s = -r; s <= r; s++) if (q * q + s * s <= r * r + 1) m = Math.max(m, at(x + s, y + q));
      if (m < 1 && !smooth) m = Math.max(m, at(x, y - 2));
      px[o] = 7; px[o + 1] = 4; px[o + 2] = 13; px[o + 3] = m * 235;
    }
  }
  c.putImageData(img, 0, 0);
  if (!eye) return null;
  const top = Math.min(h, Math.ceil(pad + (LENS.y + LENS.h * 1.3) * k)), behind = c.getImageData(0, 0, w, top);       // what the Eye is painted over
  const look = (e) => { c.putImageData(behind, 0, 0); paintEye(c, e, k, pad, smooth, GAZE[mono ? 'mono' : 'colour'], top); };
  look(eye);
  return look;
}

// a wide pale eye between two lids, its iris looking to one side
function paintEye(c, { x = 0, y = 0, open = 1 }, k, pad, smooth, hues, h) {
  const [,,,,, fold, fibre] = hues;
  const lx = pad + LENS.x * k, ly = pad + LENS.y * k, a = (LENS.w / 2) * k, b = Math.max(0.6, (LENS.h / 2) * k * open), [ink, ring, iris, white, shade] = hues;
  const lens = (g) => { const p = new Path2D(), n = 40; for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1; p.lineTo(lx + t * (a + g), ly - (1 - t * t) * (b + g)); } for (let i = n; i >= 0; i--) { const t = (i / n) * 2 - 1; p.lineTo(lx + t * (a + g), ly + (1 - t * t) * (b * 0.92 + g)); } p.closePath(); return p; };
  const put = (p, col, clip) => {                               // whole pixels only, or none
    c.save(); if (clip) c.clip(clip);
    c.fillStyle = col; c.fill(p); c.restore();
  };
  const oval = (cx, cy, rx, ry) => { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); return p; };
  if (smooth) draw(c); else {                                   // drawn apart, then every pixel made solid or left out
    const t = document.createElement('canvas'), w = c.canvas.width; t.width = w; t.height = h;
    const g = t.getContext('2d', { willReadFrequently: true }), keep = c; c = g; draw(); c = keep;
    const I = g.getImageData(0, 0, w, h), D = I.data, P = hues.map(rgb);
    for (let i = 0; i < D.length; i += 4) {
      if (D[i + 3] < 120) { D[i + 3] = 0; continue; }
      let best = 0, bd = 1e9; for (let j = 0; j < P.length; j++) { const q = P[j], dd = (q[0] - D[i]) ** 2 + (q[1] - D[i + 1]) ** 2 + (q[2] - D[i + 2]) ** 2; if (dd < bd) { bd = dd; best = j; } }
      D[i] = P[best][0]; D[i + 1] = P[best][1]; D[i + 2] = P[best][2]; D[i + 3] = 255;
    }
    g.putImageData(I, 0, 0); c.drawImage(t, 0, 0);
  }
  function draw() {
    const L = lens(0), r = LENS.h * 0.4 * k, cx = lx + x * a * 0.42, cy = ly + y * b * 0.16;
    // the lids: heavy black metal that runs out into a thorn at either corner, with lashes standing up from it
    const lid = (up, g) => { const p = new Path2D(), n = 40, e = a * 1.34; p.moveTo(lx - e, ly - 4 * k); for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1; p.lineTo(lx + t * (a + 26 * k), ly - up * Math.pow(1 - t * t, 0.8) * (b0 + g * k) - 4 * k * Math.abs(t)); } p.lineTo(lx + e, ly - 4 * k); p.lineTo(lx, ly + up * 6 * k); p.closePath(); return p; };
    const b0 = (LENS.h / 2) * k;
    for (let i = 0; i < 7; i++) { const t = (i - 3) / 3.6, x0 = lx + t * a, y0 = ly - (1 - t * t) * (b0 + 18 * k), q = new Path2D(); q.moveTo(x0 - 9 * k, y0 + 12 * k); q.quadraticCurveTo(x0 + t * 14 * k - 3 * k, y0 - 20 * k, x0 + t * 40 * k, y0 - (52 - 26 * t * t) * k); q.quadraticCurveTo(x0 + t * 14 * k + 8 * k, y0 - 14 * k, x0 + 9 * k, y0 + 12 * k); put(q, ink); }
    put(lid(1, 34), ink); put(lid(-1, 22), ink);
    { c.save(); const p = new Path2D(); for (let i = 0; i <= 30; i++) { const t = (i / 30) * 1.7 - 0.85; p.lineTo(lx + t * a, ly - (1 - t * t) * (b0 + 20 * k)); } c.strokeStyle = fold; c.lineWidth = Math.max(1, 5 * k); c.stroke(p); c.restore(); }
    put(lens(Math.max(1, 7 * k)), ink); put(L, white);
    put(oval(lx, ly - b * 1.32, a * 1.02, b * 0.62), shade, L);                                                // the upper lid's shadow
    put(oval(cx, cy, r, r), ink, L); put(oval(cx, cy, r * 0.88, r * 0.88), ring, L); put(oval(cx, cy, r * 0.7, r * 0.7), iris, L);
    { c.save(); c.clip(L); c.strokeStyle = fibre; c.lineWidth = Math.max(1, 5 * k); for (let i = 0; i < 12; i++) { const q = (i + 0.5) * Math.PI / 6; c.beginPath(); c.moveTo(cx + Math.cos(q) * r * 0.4, cy + Math.sin(q) * r * 0.4); c.lineTo(cx + Math.cos(q) * r * 0.74, cy + Math.sin(q) * r * 0.74); c.stroke(); } c.restore(); }
    put(oval(cx, cy, r * 0.2, r * 0.52), ink, L); put(oval(cx - r * 0.34, cy - r * 0.36, r * 0.15, r * 0.15), white, L);
  }
}
