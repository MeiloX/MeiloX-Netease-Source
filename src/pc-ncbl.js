// Web sessions report the desktop NCBL play logs (_plv/_pld) to clientlog3.
// The Web weblog endpoint could refresh "recently played" without counting listening time or rank.
// The host's netease.history SDK applies the NCBL v3 envelope to the record passed here.
const PC_NCBL_ENDPOINT = 'https://clientlog3.music.163.com/api/clientlog/encrypt/upload?multiupload=true';
const PC_NCBL_APP_VERSION = '3.1.35';
const PC_NCBL_VERSION_CODE = '205293';
const PC_NCBL_OS_VERSION = 'Microsoft-Windows-10-Professional-build-19045-64bit';
const PC_NCBL_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/91.0.4472.164 NeteaseMusicDesktop/';

function pcNcblContext(context, state) {
  const session = cookie(context, state.store);
  const musicU = token(session, 'MUSIC_U');
  if (!musicU) return null;
  const identity = wireIdentity(context, state.store);
  let nnidTime = Number(identity.nnidTime);
  if (!Number.isFinite(nnidTime) || nnidTime <= 0) {
    nnidTime = Date.now();
    identity.nnidTime = nnidTime;
    state.store.wireIdentity = JSON.stringify(identity);
  }
  const version = token(session, 'appver') || PC_NCBL_APP_VERSION;
  const versionCode = token(session, 'versioncode') || PC_NCBL_VERSION_CODE;
  return {
    app: {
      nsm: token(session, 'WEVNSM') || '1.0.0',
      cid: token(session, 'WNMCID') || identity.wnmcid,
      channel: token(session, 'channel') || 'netease',
      version,
      versionCode,
    },
    device: {
      id: token(session, 'deviceId') || token(session, 'sDeviceId') || '',
      ti: token(session, 'NMTID') || identity.nmtid,
      sign: token(session, 'clientSign') || '',
      model: token(session, 'mode') || token(session, 'mobilename') || '',
      nnid: token(session, '_ntes_nnid') || (identity.nuid + ',' + nnidTime),
      nuid: token(session, '_ntes_nuid') || identity.nuid,
      csrf: token(session, '__csrf') || identity.csrf,
      systemType: 'pc',
      systemVersion: token(session, 'osver') || PC_NCBL_OS_VERSION,
    },
    auth: {
      token: musicU,
      sessionId: token(session, 'JSESSIONID-WYYY') || '',
      vipType: token(session, 'vipType') || '',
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

function historyMeta(snapshot) {
  if (snapshot.platform === 'pc') return pcNcblMeta(snapshot.pcCtx);
  return {
    MUSIC_U: snapshot.musicU,
    URS_APPID: snapshot.ursAppId,
    appver: MOBILE_PROFILE.appver,
    buildver: MOBILE_PROFILE.buildver,
  };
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
    name: text(p.title, 1000),
    artist: text(p.artist, 1000),
    durationMs: integer(p.durationMs, 0, 0, Number.MAX_SAFE_INTEGER),
    startedAtMs: integer(p.startedAtMs, 0, 1, Number.MAX_SAFE_INTEGER),
  };
}

function snapshotHistory(context, state) {
  const kind = String(state.store?.sessionType || context.config?.sessionType || '').toLowerCase();
  if (kind !== 'web') return mobileSnapshotHistory(context, state);
  return pcSnapshotHistory(context, state);
}

function pcNcblSong(snapshot, parameters) {
  const totalMs = Number(parameters.durationMs) || Number(snapshot.durationMs) || 0;
  const total = Math.max(1, Math.floor(totalMs / 1000));
  return {
    id: snapshot.songId,
    name: snapshot.name || text(parameters.title, 1000),
    artist: snapshot.artist || text(parameters.artist, 1000),
    bitrate: 320,
    level: 'exhigh',
    vip: false,
    time: total,
  };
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
  const song = pcNcblSong(snapshot, p);
  const source = pcNcblSource(snapshot);
  const now = Date.now();
  const ts = Math.floor(now / 1000);
  const raw = Number(p.playedDurationMs ?? ((Number(p.timeSeconds) || 0) * 1000));
  const seconds = Number.isFinite(raw) ? Math.floor(raw / 1000) : 0;
  const played = Math.max(1, Math.min(seconds, song.time));
  const data = start
    ? pcNcblBuildPlv(snapshot.pcCtx, song, source, now)
    : pcNcblBuildPld(snapshot.pcCtx, song, source, played, text(p.endReason || 'interrupt', 100), now);
  return ts + '\u0001' + (start ? '_plv' : '_pld') + '\u0001' + JSON.stringify(data);
}

function ncblRecord(snapshot, state) {
  if (snapshot && snapshot.platform === 'pc') return pcNcblRecord(snapshot, state);
  return mobileNcblRecord(snapshot, state);
}

function historyPcEncoded(context, state, snapshot, result) {
  if (typeof result?.bodyBase64 !== 'string') problem('UNAVAILABLE');
  const encoded = decodeBase64(result.bodyBase64);
  if (encoded.length > 196608) problem('INVALID_RESPONSE');
  const random = secureHex(context, 8);
  const sequence = integer(state.store.pcHistorySequence, 0, 0, Number.MAX_SAFE_INTEGER);
  state.store.pcHistorySequence = String(sequence + 1);
  const fileName = 'op_' + (10000 + (parseInt(random.slice(0, 6), 16) % 90000)) + '_0_' +
    (1 + parseInt(random.slice(6, 14), 16));
  const boundary = secureHex(context, 9);
  const head = '--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="' + fileName +
    '"\r\nContent-Type: multipart/form-data\r\n\r\n';
  const tail = '\r\n--' + boundary + '--\r\n';
  const ascii = value => Array.from(value).map(char => char.charCodeAt(0));
  const bodyBytes = ascii(head).concat(encoded, ascii(tail));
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
    body: base64Bytes(bodyBytes),
    bodyEncoding: 'base64',
    responseEncoding: 'utf8',
    errorResponse: true,
  };
  return {request, state: {...state, step: 'historyPcNcbl', historyFileName: fileName}};
}

function historyEncoded(context, state, result) {
  const snapshot = historySnapshot(state);
  if (snapshot && snapshot.platform === 'pc') return historyPcEncoded(context, state, snapshot, result);
  return mobileHistoryEncoded(context, state, result);
}

function respondPcNcblHistory(response, state, context) {
  let body = null;
  try {
    if (typeof response.body === 'string' && response.body.length <= 65536) body = parseJSON(response.body);
  } catch (_) {}
  const httpStatus = integer(response.status);
  const code = body?.code == null ? null : Number(body.code);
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

function respondHistory(response, state, context) {
  if (state.step === 'historyPcNcbl') return respondPcNcblHistory(response, state, context);
  return mobileRespondHistory(response, state, context);
}
