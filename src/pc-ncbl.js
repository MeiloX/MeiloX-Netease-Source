// Web sessions report the desktop NCBL play logs (_plv/_pld) to clientlog3.
// The Web weblog endpoint could refresh "recently played" without counting listening time or rank.
// The host's netease.history SDK applies the NCBL v3 envelope to the record passed here.
const PC_NCBL_ENDPOINT = 'https://clientlog3.music.163.com/api/clientlog/encrypt/upload?multiupload=true';
const PC_NCBL_APP_VERSION = '3.1.35';
const PC_NCBL_VERSION_CODE = '205293';
const PC_NCBL_OS_VERSION = 'Microsoft-Windows-10-Professional-build-19045-64bit';
const PC_NCBL_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/91.0.4472.164 NeteaseMusicDesktop/';

function pcNcblToken(value, max = 512, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max || /[^\x20-\x7e]/.test(trimmed) || trimmed.includes(';')) return fallback;
  return trimmed;
}

function pcNcblVersion(session, pcCookie) {
  if (!pcCookie) return {version: PC_NCBL_APP_VERSION, versionCode: PC_NCBL_VERSION_CODE};
  const rawAppver = pcNcblToken(token(session, 'appver'), 64);
  const rawCode = pcNcblToken(token(session, 'versioncode'), 32);
  const fourPart = rawAppver.match(/^([0-9]+\.[0-9]+\.[0-9]+)\.([0-9]+)$/);
  if (fourPart) return {version: fourPart[1], versionCode: fourPart[2]};
  const threePart = rawAppver.match(/^([0-9]+\.[0-9]+\.[0-9]+)$/);
  if (threePart) {
    return {
      version: threePart[1],
      versionCode: /^[0-9]+$/.test(rawCode) ? rawCode : PC_NCBL_VERSION_CODE,
    };
  }
  return {version: PC_NCBL_APP_VERSION, versionCode: PC_NCBL_VERSION_CODE};
}

function pcNcblContext(context, state) {
  const session = cookie(context, state.store);
  const musicU = token(session, 'MUSIC_U');
  if (!musicU || musicU.length > 4096 || /[^\x20-\x7e]/.test(musicU)) return null;
  const identity = wireIdentity(context, state.store);
  let nnidTime = Number(identity.nnidTime);
  if (!Number.isSafeInteger(nnidTime) || nnidTime <= 0) {
    nnidTime = Date.now();
    identity.nnidTime = nnidTime;
    state.store.wireIdentity = JSON.stringify(identity);
  }
  const pcCookie = token(session, 'os').toLowerCase() === 'pc';
  const {version, versionCode} = pcNcblVersion(session, pcCookie);
  return {
    app: {
      nsm: pcNcblToken(token(session, 'WEVNSM'), 64, '1.0.0'),
      cid: pcNcblToken(token(session, 'WNMCID'), 128, identity.wnmcid),
      channel: pcCookie ? pcNcblToken(token(session, 'channel'), 64, 'netease') : 'netease',
      version,
      versionCode,
    },
    device: {
      id: pcCookie ? pcNcblToken(token(session, 'deviceId') || token(session, 'sDeviceId'), 256) : '',
      ti: pcNcblToken(token(session, 'NMTID'), 128, identity.nmtid),
      sign: pcCookie ? pcNcblToken(token(session, 'clientSign'), 256) : '',
      model: pcCookie ? pcNcblToken(token(session, 'mode') || token(session, 'mobilename'), 128) : '',
      nnid: pcNcblToken(token(session, '_ntes_nnid'), 128, identity.nuid + ',' + nnidTime),
      nuid: pcNcblToken(token(session, '_ntes_nuid'), 128, identity.nuid),
      csrf: pcNcblToken(token(session, '__csrf'), 128, identity.csrf),
      systemType: 'pc',
      systemVersion: (pcCookie && pcNcblToken(token(session, 'osver'), 128)) || PC_NCBL_OS_VERSION,
    },
    auth: {
      token: musicU,
      sessionId: pcNcblToken(token(session, 'JSESSIONID-WYYY'), 256),
      vipType: pcNcblToken(token(session, 'vipType'), 32),
    },
  };
}

function pcNcblMeta(ctx) {
  return {
    'JSESSIONID-WYYY': ctx.auth.sessionId,
    MUSIC_U: ctx.auth.token,
    NMTID: ctx.device.ti,
    WEVNSM: ctx.app.nsm,
    WNMCID: ctx.app.cid,
    __csrf: ctx.device.csrf,
    _iuqxldmzr_: '33',
    _ntes_nnid: ctx.device.nnid,
    _ntes_nuid: ctx.device.nuid,
    appver: ctx.app.version + '.' + ctx.app.versionCode,
    channel: ctx.app.channel,
    clientSign: ctx.device.sign,
    deviceId: ctx.device.id,
    mode: ctx.device.model,
    ntes_kaola_ad: '1',
    os: ctx.device.systemType,
    osver: ctx.device.systemVersion,
  };
}

function pcNcblCookie(ctx) {
  return [
    'JSESSIONID-WYYY=' + ctx.auth.sessionId,
    'MUSIC_U=' + ctx.auth.token,
    'NMTID=' + ctx.device.ti,
    'WEVNSM=' + ctx.app.nsm,
    'WNMCID=' + ctx.app.cid,
    '__csrf=' + ctx.device.csrf,
    '__remember_me=true',
    '_iuqxldmzr_=33',
    '_ntes_nnid=' + ctx.device.nnid,
    '_ntes_nuid=' + ctx.device.nuid,
    'appver=' + ctx.app.version + '.' + ctx.app.versionCode,
    'channel=' + ctx.app.channel,
    'clientSign=' + ctx.device.sign,
    'deviceId=' + ctx.device.id,
    'mode=' + ctx.device.model,
    'ntes_kaola_ad=1',
    'os=' + ctx.device.systemType,
    'osver=' + ctx.device.systemVersion,
  ].join('; ');
}

function pcSnapshotHistory(context, state) {
  const ctx = pcNcblContext(context, state);
  if (!ctx) return null;
  const p = state.params.parameters;
  const {songId, source, sourceId} = historySource(p);
  return {
    platform: 'pc',
    pcCtx: ctx,
    key: historySessionKey(p),
    musicU: ctx.auth.token,
    songId,
    source,
    sourceId,
    durationMs: pcNcblMs(p.durationMs),
    startedAtMs: integer(p.startedAtMs, 0, 1, Number.MAX_SAFE_INTEGER),
  };
}

function pcNcblMs(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function pcNcblDurationSeconds(snapshot, parameters) {
  const totalMs = pcNcblMs(parameters.durationMs) || pcNcblMs(snapshot.durationMs);
  return totalMs > 0 ? Math.max(1, Math.floor(totalMs / 1000)) : 0;
}

function pcNcblSource(snapshot) {
  const type = ['list', 'album', 'artist', 'track'].includes(snapshot.source) ? snapshot.source : 'track';
  return {id: String(snapshot.sourceId || snapshot.songId), type: 'track', name: type};
}

function pcNcblBuildPlv(ctx, song, source, now) {
  const addRefer = `[F:63][${now}#933#${ctx.app.version}#${ctx.app.versionCode}#c9156c3][e][2][23][cell_pc_songlist_song:2|page_pc_songlist_songflow|page_mine_like_music][${song.id}:song:x:x|:::|${source.id}:list::]`;
  const multiRefers = [
    '[F:26][s][18][_ai]',
    '[F:26][s][12][_ai]',
    `[F:63][${now}#933#${ctx.app.version}#${ctx.app.versionCode}#c9156c3][e][2][8][cell_pc_main_tab_entrance:6|page_pc_main_tab][我喜欢的音乐:spm::|:::]`,
    '[F:26][s][5][_ai]',
    '[F:26][s][0][_ai]',
  ];
  return {
    mode: 'circulation', download: 0, alg: '', status: 'front', id: String(song.id), bitrate: song.bitrate,
    type: 'song', is_listentogether: 0, source: source.name, is_heart: 0, resource_ratio: '',
    resource_time: song.time, musiceffect_id: '', app_mode: 2, bitrate_level: song.level, _addrefer: addRefer,
    _multirefers: multiRefers, vipType: ctx.auth.vipType, fee: 1, file: 4, rightSource: 0, sourceId: source.id,
    sourcetype: source.type, libra_abt: '', channel: ctx.app.channel, curStartChannel: '',
  };
}

function pcNcblBuildPld(ctx, song, source, played, endReason, now) {
  const addRefer = `[F:63][${now}#616#${ctx.app.version}#${ctx.app.versionCode}#c9156c3][e][2][92][btn_pc_cover_play|cell_pc_songlist_song:6|page_pc_songlist_songflow|page_mine_like_music][:::|${song.id}:song:x:x|:::|${source.id}:list::]`;
  const multiRefers = [
    '[F:26][s][87][_ai]', '[F:26][s][81][_ai]', '[F:26][s][75][_ai]', '[F:26][s][69][_ai]', '[F:26][s][63][_ai]',
  ];
  return {
    mode: 'circulation', download: 0, alg: '', status: 'front', id: String(song.id), time: played, type: 'song',
    is_listentogether: 0, source: source.name, is_heart: 0, realtime: played, resource_ratio: '',
    resource_time: song.time, musiceffect_id: '1001', app_mode: 1, lyriceffect: 'default',
    displayMode: 'classic', bitrate: song.bitrate, bitrate_level: song.level, _addrefer: addRefer,
    _multirefers: multiRefers, vipType: ctx.auth.vipType, fee: 8, file: 4, rightSource: 0, sourceId: source.id,
    sourcetype: source.type, end: endReason, libra_abt: '', channel: ctx.app.channel, curStartChannel: '',
  };
}

function pcNcblRecord(snapshot, state) {
  const p = state.params.parameters;
  const start = state.params.action === 'recordPlaybackStart';
  const durationSeconds = pcNcblDurationSeconds(snapshot, p);
  const source = pcNcblSource(snapshot);
  const at = integer(start ? (p.startedAtMs || snapshot.startedAtMs) : p.endedAtMs, Date.now(), 1, Number.MAX_SAFE_INTEGER);
  const ts = Math.floor(at / 1000);
  const rawMs = p.playedDurationMs != null ? pcNcblMs(p.playedDurationMs) : pcNcblMs(p.timeSeconds) * 1000;
  const rawSeconds = Math.floor(rawMs / 1000);
  const played = durationSeconds > 0 ? Math.min(rawSeconds, durationSeconds) : rawSeconds;
  const song = {
    id: snapshot.songId,
    bitrate: 320,
    level: 'exhigh',
    time: durationSeconds > 0 ? durationSeconds : (start ? 0 : played),
  };
  const data = start
    ? pcNcblBuildPlv(snapshot.pcCtx, song, source, at)
    : pcNcblBuildPld(snapshot.pcCtx, song, source, played, text(p.endReason || 'interrupt', 100), at);
  return ts + '\u0001' + (start ? '_plv' : '_pld') + '\u0001' + JSON.stringify(data);
}

function historyPcEncoded(context, state, snapshot, result) {
  if (typeof result?.bodyBase64 !== 'string') {
    state.historyNcbl = {fileAccepted: false};
    return historyWeblog(context, state);
  }
  const encoded = decodeBase64(result.bodyBase64);
  if (encoded.length > 196608) problem('INVALID_RESPONSE');
  const random = secureHex(context, 8);
  const fileName = 'op_' + (10000 + (parseInt(random.slice(0, 6), 16) % 90000)) + '_0_' +
    (1 + parseInt(random.slice(6, 14), 16));
  const boundary = secureHex(context, 9);
  const head = utf8Bytes('--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="' + fileName +
    '"\r\nContent-Type: multipart/form-data\r\n\r\n');
  const tail = utf8Bytes('\r\n--' + boundary + '--\r\n');
  const ctx = snapshot.pcCtx;
  const request = {
    url: PC_NCBL_ENDPOINT,
    method: 'POST',
    headers: {
      'Content-Type': 'multipart/form-data; boundary=' + boundary,
      Referer: 'https://music.163.com/di',
      'User-Agent': PC_NCBL_USER_AGENT + ctx.app.version,
      'Accept-Language': 'zh-CN,zh;q=0.8',
      Cookie: pcNcblCookie(ctx),
    },
    body: base64Bytes(head.concat(encoded, tail)),
    bodyEncoding: 'base64',
    responseEncoding: 'utf8',
    errorResponse: true,
  };
  return {request, state: {...state, step: 'historyPcNcbl', historyFileName: fileName}};
}

function respondPcNcblHistory(response, state, context) {
  let body = null;
  try {
    if (typeof response.body === 'string' && response.body.length <= 65536) body = parseJSON(response.body);
  } catch (_) {}
  const httpStatus = integer(response.status);
  const rawCode = body?.code == null ? null : Number(body.code);
  const code = Number.isInteger(rawCode) ? rawCode : null;
  const accepted = httpStatus >= 200 && httpStatus < 300;
  const fileAccepted = accepted && code === 200 && array(body?.data?.successfiles).includes(state.historyFileName);
  delete state.store.ncblEnding;
  return done({
    httpAccepted: accepted,
    httpStatus,
    code,
    message: null,
    exceptionType: null,
    failureReason: fileAccepted ? null : response.error || 'UNAVAILABLE',
    endpoint: PC_NCBL_ENDPOINT,
    ncbl: {fileAccepted, httpStatus, businessCode: code, skipped: false},
  }, state, context);
}
