{
  const $ = id => document.getElementById(id);
  const QUIET = 4; // 스캔에 필요한 바깥 여백(칸 수)
  const SAMPLE = 'https://example.com/';
  const KEY = 'qr-link';
  let current = null; // { code, url, color }
  let downloads = null;
  const SHORT = 'https://is.gd/';
  const SHORT_NOTE = '버튼을 누르면 링크가 단축 서비스 is.gd로 전송됩니다. 만든 짧은 링크는 나중에 지울 수 없어요.';
  let original = null; // 줄이기 전 링크
  let shortening = false;

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

  // 입력값을 완전한 링크로 바꾼다. 링크가 아니면 null.
  function toUrl(text) {
    if (/\s/.test(text)) return null;
    try {
      const url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
      return /[^.]\.[^.]/.test(url.hostname) ? url.href : null;
    } catch {
      return null;
    }
  }

  function readable(url) {
    try { return decodeURI(url); } catch { return url; }
  }

  function makeCode(url, level) {
    const code = qrcode(0, level);
    code.addData(url);
    code.make();
    return code;
  }

  function toSvg(code, color) {
    const n = code.getModuleCount();
    const total = n + QUIET * 2;
    let d = '';
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (code.isDark(r, c)) d += `M${c + QUIET} ${r + QUIET}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">` +
      `<path fill="#fff" d="M0 0h${total}v${total}H0z"/><path fill="${color}" d="${d}"/></svg>`;
  }

  function toPng({ code, color }, size) {
    const n = code.getModuleCount();
    // 칸 크기를 정수로 맞춰야 경계가 흐려지지 않는다.
    const cell = Math.max(1, Math.floor(size / (n + QUIET * 2)));
    const side = Math.max(size, cell * (n + QUIET * 2));
    const start = Math.floor((side - cell * n) / 2);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, side, side);
    ctx.fillStyle = color;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (code.isDark(r, c)) ctx.fillRect(start + c * cell, start + r * cell, cell, cell);
    return new Promise((ok, fail) =>
      canvas.toBlob(blob => blob ? ok(blob) : fail(new Error('PNG 변환 실패')), 'image/png'));
  }

  // 흰 바탕과의 명도 대비
  function contrast(hex) {
    const [r, g, b] = [1, 3, 5].map(i => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
  }

  function getColor() {
    return document.querySelector('[name=color]:checked')?.value ?? $('custom').value;
  }

  function render() {
    const text = $('link').value.trim();
    const color = getColor();
    let url = text ? toUrl(text) : null;
    let msg = '';
    let code = null;

    if (text && !url) msg = '링크 주소를 확인해 주세요. 예: www.youtube.com';
    if (url) {
      try {
        code = makeCode(url, $('level').value);
      } catch {
        msg = '링크가 너무 길어요. 오류 복원을 낮추거나 짧은 링크를 써 주세요.';
      }
    }
    if (code && contrast(color) < 4) msg = '색이 연해서 스캔이 안 될 수 있어요. 더 진한 색을 골라 주세요.';

    current = code && { code, url, color };
    $('qr').innerHTML = toSvg(code ?? makeCode(SAMPLE, 'M'), color);
    $('qr').classList.toggle('sample', !code);
    $('caption').textContent = code ? readable(url) : text ? '아직 만들 수 없어요' : '링크를 넣으면 여기에 나타나요';
    $('msg').textContent = msg;
    $('msg').classList.toggle('bad', !!msg);
    $('link').setAttribute('aria-invalid', String(!!text && !code));
    $('clear').hidden = !$('link').value;
    $('done').textContent = '';
    for (const id of ['png', 'svg', 'copy']) $(id).disabled = !code;
    document.querySelector('.custom').classList.toggle('on', !document.querySelector('[name=color]:checked'));
    $('shorten').disabled = shortening || !url || url.startsWith(SHORT);
    try { sessionStorage.setItem(KEY, $('link').value); } catch {}
  }

  // 새 링크를 입력하면 이전 단축 결과를 지운다.
  function resetShort(note = SHORT_NOTE) {
    original = null;
    $('restore').hidden = $('manual').hidden = true;
    $('shortmsg').textContent = note;
  }

  async function requestShort(url) {
    const res = await fetch(`${SHORT}create.php?format=json&url=${encodeURIComponent(url)}`, {
      signal: AbortSignal.timeout(10000), referrerPolicy: 'no-referrer', credentials: 'omit',
    });
    const data = await res.json();
    if (typeof data.shorturl !== 'string' || !data.shorturl.startsWith(SHORT)) throw new Error('단축 실패');
    return data.shorturl;
  }

  async function shorten() {
    const before = $('link').value;
    const url = toUrl(before.trim());
    if (!url || shortening) return;
    resetShort('줄이는 중이에요…');
    shortening = true;
    $('shorten').disabled = true;
    let short = null;
    try { short = await requestShort(url); } catch {}
    shortening = false;
    if ($('link').value !== before) { render(); return; } // 그사이 링크가 바뀌면 결과를 버린다.
    if (short) {
      $('link').value = short;
      original = before;
      $('restore').hidden = false;
      $('shortmsg').textContent = '링크를 줄였어요. QR도 짧은 링크로 바뀌었습니다.';
    } else {
      $('manual').href = `${SHORT}create.php?url=${encodeURIComponent(url)}`;
      $('manual').hidden = false;
      $('shortmsg').textContent = '여기서는 줄이지 못했어요. is.gd에서 줄인 링크를 복사해 위 칸에 붙여 넣어 주세요.';
    }
    render();
  }

  async function save(blob, filename) {
    if (window.claude?.use) {
      if (!downloads) throw new Error('이 화면에서는 저장할 수 없음');
      await downloads.save({ filename, data: blob });
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  function filename(ext) {
    return `qr-${new URL(current.url).hostname.replace(/^www\./, '')}.${ext}`;
  }

  function action(id, run, ok, fail) {
    $(id).addEventListener('click', async () => {
      if (!current) return;
      try {
        await run();
        $('done').textContent = ok;
      } catch {
        $('done').textContent = fail;
      }
    });
  }

  const saveFail = '저장하지 못했어요. 다시 시도하거나 QR을 화면 캡처해 주세요.';
  action('png', async () => {
    const name = filename('png');
    await save(await toPng(current, +$('size').value), name);
  }, 'PNG 파일로 저장했어요.', saveFail);
  action('svg', () => save(new Blob([toSvg(current.code, current.color)], { type: 'image/svg+xml' }), filename('svg')),
    'SVG 파일로 저장했어요.', saveFail);
  // Safari는 클릭 직후에만 복사를 허용하므로 Promise를 그대로 넘긴다.
  action('copy', () => navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng(current, +$('size').value) })]),
    '이미지를 복사했어요. 문서에 붙여 넣어 보세요.', '이 브라우저에서는 복사할 수 없어요. PNG 저장을 써 주세요.');

  $('form').addEventListener('submit', e => { e.preventDefault(); $('link').blur(); });
  $('link').addEventListener('input', () => { resetShort(); render(); });
  $('shorten').addEventListener('click', shorten);
  $('restore').addEventListener('click', () => {
    $('link').value = original;
    resetShort();
    render();
  });
  $('level').addEventListener('change', render);
  $('colors').addEventListener('change', render);
  const pickCustom = () => {
    for (const el of document.querySelectorAll('[name=color]')) el.checked = false;
    render();
  };
  $('custom').addEventListener('input', pickCustom);
  $('custom').addEventListener('click', pickCustom);
  $('clear').addEventListener('click', () => { $('link').value = ''; resetShort(); render(); $('link').focus(); });

  try { $('link').value = sessionStorage.getItem(KEY) ?? ''; } catch {}
  resetShort();
  render();
  window.claude?.use?.('downloads').then(d => { downloads = d; }, () => {});
}
