import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
// The focused invocation restricts V8 old-space to 16 MiB to catch allocation regressions.
function assertLargeJSON(scope){
 const largeText='x'.repeat(728000)+' quoted "9223372036854775806" \\ slash',largeJson=JSON.stringify({code:200,data:{text:largeText,unsafe:'UNSAFE_ID',safe:1700000000000,decimal:1.25,exponent:1e30}}).replace('"UNSAFE_ID"','9223372036854775806');
 scope.largeJsonFixture=largeJson;
 try{const parsed=vm.runInContext('parseJSON(largeJsonFixture)',scope);assert.equal(parsed.data.text,largeText);assert.equal(parsed.data.unsafe,'9223372036854775806');assert.equal(parsed.data.safe,1700000000000);assert.equal(parsed.data.decimal,1.25);assert.equal(parsed.data.exponent,1e30);}finally{delete scope.largeJsonFixture;}
}
function assertInterfaceMetadata(source){
 const ids=Array.from({length:1534},(_,i)=>String(2000000000+i));
 const song=id=>({id,name:'东方幻想乡歌曲 '+id,ar:[{id:8,name:'Yonder Voice'},{id:9,name:'瑶山百霊'}],al:{id:10,name:'永远的幻想乡精选集',picUrl:'https://p1.music.126.net/abcdefghijklmnopqrstuv==/109951167890123456.jpg'},dt:281234});
 const playlist={id:10,name:'Metadata playlist',creator:{userId:7},specialType:5,trackCount:ids.length,trackIds:ids.map(id=>({id})),tracks:ids.slice(0,1000).map(song)};
 const context={config:{cookie:'MUSIC_U=interface-session',sessionType:'mobile'},storage:{},account:{userId:'7'},secureRandomBase64:Buffer.alloc(256,1).toString('base64'),cache:new Proxy({},{get(){assert.fail('The source must not access a cache');}})};
 const request=source['playlist.get']({playlistId:'10',metadataLimit:5000},context);assert.equal(JSON.parse(request.request.body).n,5000);assert.equal(request.request.errorResponse,undefined);
 const loaded=source.onResponse('playlist.get',{status:200,body:JSON.stringify({code:200,playlist})},request.state,context);assert.equal(loaded.error,undefined);assert.deepEqual([...loaded.result.trackIds],ids);assert.equal(loaded.result.tracks.length,1000);assert.equal(loaded.result.trackCount,1534);assert.equal(loaded.storage.playlistShuffleSnapshot,undefined);assert.deepEqual(Object.keys(loaded.storage),['wireIdentity']);assert(Buffer.byteLength(JSON.stringify(loaded))>256*1024);assert(Buffer.byteLength(JSON.stringify(loaded))<2*1024*1024);
 const legacy=source['playlist.get']({playlistId:'10'},context);assert.equal(JSON.parse(legacy.request.body).n,1);
 const chosen=[ids[999],ids[2],ids[700],ids[2]],batch=source['catalog.tracks']({trackIds:chosen},context);assert.equal(JSON.parse(JSON.parse(batch.request.body).c).length,3);
 const completed=source.onResponse('catalog.tracks',{status:200,body:JSON.stringify({code:200,songs:[song(ids[700]),song(ids[2]),song(ids[999])]})},batch.state,context);assert.deepEqual([...completed.result].map(track=>track.trackId),chosen);assert.deepEqual(Object.keys(completed.storage),['wireIdentity']);
 const maximum=source['catalog.tracks']({trackIds:ids.slice(0,1000)},context);assert.equal(maximum.error,undefined);assert.equal(JSON.parse(JSON.parse(maximum.request.body).c).length,1000);assert.equal(source['catalog.tracks']({trackIds:ids.slice(0,1001)},context).error,'INVALID_RESPONSE');
 const largeIds=Array.from({length:9816},(_,i)=>String(3000000000+i));const large=source.onResponse('playlist.get',{status:200,body:JSON.stringify({code:200,playlist:{...playlist,trackCount:largeIds.length,trackIds:largeIds.map(id=>({id})),tracks:[]}})},legacy.state,context);assert.equal(large.result.trackIds.length,9816);assert.deepEqual(Object.keys(large.storage),['wireIdentity']);
}
if(process.argv.slice(2).length){
 assert.deepEqual(process.argv.slice(2),['--focus=large-json']);
 const scope=vm.createContext({Date});vm.runInContext(readFileSync(new URL('src/protocol.js',import.meta.url),'utf8'),scope);
 assertLargeJSON(scope);const metadataScope=vm.createContext({Date});vm.runInContext(readFileSync(new URL('index.js',import.meta.url),'utf8'),metadataScope);assertInterfaceMetadata(metadataScope.sourcePlugin);console.log('NetEase large JSON and interface metadata heap regressions passed.');process.exit(0);
}
const manifest=JSON.parse(readFileSync(new URL('manifest.json',import.meta.url)));
assert.equal(manifest.catalogBatchSize,1000);assert.deepEqual(manifest.discardStorageKeys,['playlistShuffleSnapshot','officialShuffleState','accountKey','userId','profile','playlistMetadata','playlistMetadataInfo','ursLoginToken']);assert.deepEqual(manifest.sessionKeys,['cookie','sessionType']);assert.deepEqual(manifest.sessionCookieNames,{cookie:['MUSIC_U']});
assert(!manifest.concurrentReadOperations.includes('account.get'));
for(const operation of manifest.concurrentReadOperations){assert(manifest.capabilities.includes(operation));assert(!['track.like','collection.save','playlist.create','playlist.update','playlist.delete','playlist.addTracks','playlist.removeTracks','playlist.reorderTracks'].includes(operation));}
for(const [feature,actions]of Object.entries(manifest.concurrentReadFeatures))for(const action of actions)assert(manifest.features[feature].includes(action));
assert.deepEqual(manifest.concurrentReadFeatures.cloud,['cloudSongs']);assert(manifest.concurrentReadFeatures.podcasts.includes('podcastHome'));assert(manifest.concurrentReadFeatures.social.includes('songWiki'));assert(manifest.concurrentReadFeatures.login.includes('sessionState'));
assert.deepEqual(manifest.concurrentReadFeatures.playback,['alternateVersion']);
assert.equal(manifest.concurrentReadFeatures.history,undefined);assert(!manifest.concurrentReadFeatures.login.includes('logout'));assert(!manifest.concurrentReadFeatures.cloud.includes('uploadCloudSong'));
// Contract model for the host's hostname-only network grant matching.
function hasNetworkGrant(host){
 if(typeof host!=='string'||host.length>253)return false;
 const normalized=host.toLowerCase(),labels=normalized.split('.');
 if(labels.length<2||labels.some(label=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))return false;
 return manifest.permissions.network.some(grant=>grant.startsWith('*.')?normalized.endsWith(grant.slice(1)):normalized===grant);
}
const scope=vm.createContext({Date});
vm.runInContext(readFileSync(new URL('index.js',import.meta.url),'utf8'),scope,{timeout:1000});
const plugin=scope.sourcePlugin;
assertInterfaceMetadata(plugin);
const clone=value=>JSON.parse(JSON.stringify(value));
const anonymous={config:{},storage:{},nonce:'a'.repeat(64),secureRandomBase64:Buffer.alloc(256,1).toString('base64'),device:{installationId:'source-installation',osVersion:'16',model:'Fixture Device',brand:'Fixture',buildId:'TEST',resolution:'1080x2400'}};
const signed={...anonymous,config:{cookie:'MUSIC_U=fixture-session',sessionType:'mobile',userId:'7'},storage:{}};
const profile={code:200,profile:{userId:7,nickname:'Fixture user',vipType:0,avatarUrl:'https://p1.music.126.net/cover.jpg'},account:{id:7}};
const song=(id=42)=>({id,name:'Fixture song',ar:[{id:8,name:'Fixture artist'}],al:{id:9,name:'Fixture album',picUrl:'https://p1.music.126.net/cover.jpg'},dt:180000});
const playlist=(id=10,owner=7,specialType=0)=>({id,name:'Fixture list',creator:{userId:owner,nickname:'Fixture user'},specialType,trackCount:2,trackIds:[{id:42},{id:42}],coverImgUrl:'https://p1.music.126.net/cover.jpg',description:'Fixture'});
const playlistCollection=(playlist,more=false)=>({code:200,data:{playlist,more}});
function drive(operation,params,replies,context=signed){
 let result=clone(plugin[operation](clone(params),clone(context))),requests=[];
 for(let n=0;result.request;n++){
  assert(n<4,'Each isolated operation remains within four HTTP requests');
  const request=result.request;requests.push(request);
  assert.equal(request.sdk,'netease.transport');
  assert.equal(new URL(request.url).protocol,'https:');
  assert(hasNetworkGrant(new URL(request.url).hostname));
  const next=typeof replies==='function'?replies(request,n):replies[n];assert.notEqual(next,undefined,operation+' fixture missing at '+n);
  const response=typeof next==='string'?{status:200,body:next}:{status:200,body:JSON.stringify(next.body??next),setCookies:next.setCookies??[]};
  result=clone(plugin.onResponse(operation,clone(response),clone(result.state),clone(context)));
 }
 return {result,requests};
}
function value(operation,params,replies,context){const {result}=drive(operation,params,replies,context);assert.equal(result.error,undefined);return result.result;}
for(const type of ['track','album','artist','playlist']){
 const row=type==='track'?song():type==='album'?{id:9,name:'Album',artists:[{id:8,name:'Artist'}],size:2,publishTime:1700000000000}:type==='artist'?{id:8,name:'Artist',alias:['Alias']} :playlist();
 const field={track:'songs',album:'albums',artist:'artists',playlist:'playlists'}[type];
 const {result:{result},requests}=drive('catalog.search',{type,query:'Fixture',limit:2},[{code:200,result:{[field]:[row]}}]);
 assert.equal(new URL(requests[0].url).pathname,type==='track'?'/api/cloudsearch/pc':'/api/search/get/');
 assert.equal(result.items[0].type,type);
 assert.equal(typeof result.items[0][type][type==='track'?'trackId':type+'Id'],'string');
 if(type==='album')assert.equal(result.items[0].album.publishedAtMs,1700000000000);
 if(type==='artist')assert.deepEqual(result.items[0].artist.alternateNames,['Alias']);
}
const alternateOrigin={...song(),noCopyrightRcmd:{type:2,songId:null}};
const trackSearchParams={query:'Fixture',limit:1,cursor:'2'};
const cloudTrackSearch=drive('catalog.search',trackSearchParams,[{code:200,result:{songCount:5,songs:[alternateOrigin]}}]);
assert.equal(cloudTrackSearch.requests[0].errorResponse,true);
assert.deepEqual(JSON.parse(cloudTrackSearch.requests[0].body),{s:'Fixture',type:1,limit:1,offset:2});
assert.equal(cloudTrackSearch.result.result.items[0].track.hasAlternateVersion,true);
assert.equal(cloudTrackSearch.result.result.nextCursor,'3');
assert.deepEqual(value('catalog.search',trackSearchParams,[{code:200,result:{songCount:0}}]),{items:[],hasMore:false,nextCursor:null});
for(const failedSearch of [{code:500},{code:200,result:{songCount:1}},{code:200,result:{songs:{}}},{code:200,result:{songs:[{id:0}]}}]){
 const legacySearch=drive('catalog.search',trackSearchParams,[failedSearch,{code:200,result:{songs:[song()]}}]);
 assert.equal(new URL(legacySearch.requests[1].url).pathname,'/api/search/get/');
 assert.equal(legacySearch.requests[1].errorResponse,undefined);
 assert.equal(legacySearch.result.result.items[0].track.hasAlternateVersion,undefined);
}
const captured=JSON.parse(readFileSync(new URL('test/fixtures/public-catalog.json',import.meta.url)));
for(const type of ['track','album','artist','playlist']){const projected=value('catalog.search',{type,query:'HOYO-MiX',limit:1},[captured.responses[type]],anonymous);assert.equal(projected.items.length,1);assert.equal(projected.items[0].type,type);}
for(const playCount of [0,4500000000,'4500000000']){const list={...playlist(),playCount};assert.equal(value('playlist.get',{playlistId:'10'},[{code:200,playlist:list}]).playCount,Number(playCount));assert.equal(value('catalog.search',{type:'playlist',query:'Fixture',limit:1},[{code:200,result:{playlists:[list]}}]).items[0].playlist.playCount,Number(playCount));}
for(const playCount of [undefined,null,-1,1.5,true,'unknown',Number.MAX_SAFE_INTEGER+1])assert.equal(value('playlist.get',{playlistId:'10'},[{code:200,playlist:{...playlist(),playCount}}]).playCount,undefined);
assert.equal(value('feed.discover',{},[{code:200,playlists:[{...playlist(),playCount:4500000000}],more:false}]).sections[0].items[0].playlist.playCount,4500000000);
assert.equal(value('catalog.track',{trackId:'42'},[{code:200,songs:[song()]}]).trackId,'42');
assert.equal(value('catalog.track',{trackId:'43'},[{code:200,songs:[song()]}]),null);
assert.equal(value('catalog.track',{trackId:'42'},[{code:200,songs:[alternateOrigin]}]).hasAlternateVersion,true);
assert.equal(value('catalog.track',{trackId:'42'},[{code:200,songs:[alternateOrigin],privileges:[{id:42,st:-200,pl:0,plLevel:'none'}]}]).hasAlternateVersion,true);
assert.equal(value('catalog.track',{trackId:'42'},[{code:200,songs:[alternateOrigin],privileges:[{id:99,cs:true,st:0,pl:320000,plLevel:'exhigh'}]}]).hasAlternateVersion,true);
assert.equal(value('catalog.track',{trackId:'42'},[{code:200,songs:[alternateOrigin],privileges:[{id:42,cs:true,st:0,pl:0,plLevel:'none'}]}]).hasAlternateVersion,undefined);
assert.equal(value('catalog.track',{trackId:'42'},[{code:200,songs:[alternateOrigin],privileges:[{id:42,st:0,pl:320000,plLevel:'exhigh'}]}]).hasAlternateVersion,undefined);
assert.equal(value('catalog.search',trackSearchParams,[{code:200,result:{songCount:1,songs:[{...alternateOrigin,privilege:{id:42,cs:true}}]}}]).items[0].track.hasAlternateVersion,undefined);
assert.equal(value('catalog.track',{trackId:'42'},[{code:200,songs:[{...song(),noCopyrightRcmd:{type:5}}]}]).hasAlternateVersion,undefined);
for(const count of [3,8,20,30]){
 const trackIds=Array.from({length:count},(_,index)=>String(1000+index));
 const batch=drive('catalog.tracks',{trackIds},[{code:200,songs:trackIds.toReversed().map(id=>song(id))}]);
 assert.equal(batch.requests.length,1);assert.equal(new URL(batch.requests[0].url).pathname,'/api/v3/song/detail');
 assert.deepEqual(JSON.parse(JSON.parse(batch.requests[0].body).c),trackIds.map(id=>({id})));
 assert.deepEqual(batch.result.result.map(track=>track.trackId),trackIds);assert(Buffer.byteLength(JSON.stringify(batch.result))<256*1024);
}
const partialBatch=drive('catalog.tracks',{trackIds:['43','42','43','44']},[{code:200,songs:[song(42),null,song(999),{id:0},song(43)]}]);
assert.equal(partialBatch.requests.length,1);assert.deepEqual(partialBatch.result.result.map(track=>track.trackId),['43','42','43']);assert.deepEqual(JSON.parse(JSON.parse(partialBatch.requests[0].body).c),[{id:'43'},{id:'42'},{id:'44'}]);
const damagedBatch=drive('catalog.tracks',{trackIds:['42','43','44']},[{code:200,songs:[song(42),{...song(43),name:'   '},{...song(44),ar:[{name:'   '}]}]}]);assert.equal(damagedBatch.requests.length,1);assert.deepEqual(damagedBatch.result.result.map(track=>track.trackId),['42','44']);assert.deepEqual(damagedBatch.result.result[1].artists,[]);
const emptyBatch=drive('catalog.tracks',{trackIds:[]},[]);assert.deepEqual(emptyBatch.result.result,[]);assert.equal(emptyBatch.requests.length,0);
for(const trackIds of [undefined,null,'42',[0],['../42'],Array.from({length:1001},(_,index)=>String(1000+index))])assert.equal(drive('catalog.tracks',{trackIds},[]).result.error,'INVALID_RESPONSE');
assert.equal(drive('catalog.tracks',{trackIds:['42']},[{code:200,songs:{}}]).result.error,'INVALID_RESPONSE');
assert.equal(drive('catalog.tracks',{trackIds:['42']},[{code:301}]).result.error,'AUTH_EXPIRED');
assert.deepEqual(value('catalog.tracks',{trackIds:['9007199254740993']},[{code:200,songs:[song('9007199254740993')]}]).map(track=>track.trackId),['9007199254740993']);
for(const field of ['pic_str','picId_str']){
 const album={id:9,name:'Album',[field]:'109951173516046564',picId:109951173516046560};
 const track=value('catalog.track',{trackId:'42'},[{code:200,songs:[{...song(),al:album}]}]);
 const detail=value('album.get',{albumId:'9'},[{code:200,album}]);
 assert.match(track.artworkUrl,/\/109951173516046564\.jpg$/);
 assert.equal(track.artworkUrl,detail.artworkUrl);
}
const albumCover='https://p1.music.126.net/album-cover.jpg';
const albumTracks=value('album.tracks',{albumId:'9'},[{code:200,
 album:{id:9,name:'Album',picUrl:albumCover},
 songs:[{...song(42),al:{id:9,name:'Album'}},song(43)],
}]);
assert.equal(albumTracks.items[0].artworkUrl,albumCover);
assert.equal(albumTracks.items[1].artworkUrl,song(43).al.picUrl);

const indexedAlbumSongs=[{...song(42),al:{id:9,name:'Album'}},song(43),{...song(42),al:{id:9,name:'Album'}},song(44)];
const indexedAlbumBody={code:200,album:{id:9,name:'Indexed album',size:4,picUrl:albumCover},songs:indexedAlbumSongs};
const indexedAlbum=drive('album.get',{albumId:'9',metadataLimit:2},[indexedAlbumBody]);
assert.equal(indexedAlbum.requests.length,1);assert.equal(new URL(indexedAlbum.requests[0].url).pathname,'/api/v1/album/9');
assert.deepEqual(indexedAlbum.result.result.trackIds,['42','43','42','44']);assert.deepEqual(indexedAlbum.result.result.tracks.map(track=>track.trackId),['42','43']);
assert.equal(indexedAlbum.result.result.tracks[0].artworkUrl,albumCover);assert.equal(indexedAlbum.result.result.tracks[1].artworkUrl,song(43).al.picUrl);
assert.deepEqual(Object.keys(indexedAlbum.result.storage),['wireIdentity']);
const albumPage=value('album.tracks',{albumId:'9',offset:1,limit:2},[indexedAlbumBody]);
assert.deepEqual(albumPage.items.map(track=>track.trackId),['43','42']);assert.equal(albumPage.hasMore,true);assert.equal(albumPage.nextCursor,'3');
const lastAlbumPage=value('album.tracks',{albumId:'9',cursor:'3',limit:2},[indexedAlbumBody]);assert.deepEqual(lastAlbumPage.items.map(track=>track.trackId),['44']);assert.equal(lastAlbumPage.hasMore,false);
const largerAlbum={code:200,album:{id:9,name:'Larger album',size:65},songs:Array.from({length:65},(_,index)=>song(1000+index))};
const plainAlbum=value('album.get',{albumId:'9'},[largerAlbum]);assert.equal(plainAlbum.trackIds,undefined);assert.equal(plainAlbum.tracks,undefined);
const defaultAlbum=value('album.get',{albumId:'9',includeTracks:true},[largerAlbum]);assert.equal(defaultAlbum.trackIds.length,65);assert.equal(defaultAlbum.tracks.length,30);
const largeAlbumIndex=value('album.get',{albumId:'9',metadataLimit:1},[{code:200,album:{id:9,name:'Large index',size:6001},songs:Array.from({length:6001},(_,index)=>({id:10000+index,name:'Track '+index}))}]);assert.equal(largeAlbumIndex.trackIds.length,6001);assert.equal(largeAlbumIndex.trackIds.at(-1),'16000');assert.equal(largeAlbumIndex.tracks.length,1);
for(const metadataLimit of [1,30,5000]){const detail=value('album.get',{albumId:'9',metadataLimit},[largerAlbum]);assert.equal(detail.trackIds.length,65);assert.equal(detail.tracks.length,Math.min(metadataLimit,65));}
const metadataOnlyAlbum=value('album.get',{albumId:'9',metadataLimit:2,includeTracks:false},[indexedAlbumBody]);assert.equal(metadataOnlyAlbum.albumId,'9');assert.equal(metadataOnlyAlbum.trackIds,undefined);assert.equal(metadataOnlyAlbum.tracks,undefined);
for(const body of [
 {code:200,album:{id:9,name:'Album',size:2}},
 {code:200,album:{id:9,name:'Album',size:2},songs:{}},
 {code:200,album:{id:9,name:'Album',size:3},songs:[song(42),song(43)]},
 {...indexedAlbumBody,more:true},
 {...indexedAlbumBody,songs:[song(42),{id:0},song(43),song(44)]},
 {code:200,album:{id:9,name:'Oversized album',size:100001},songs:Array(100001).fill({id:42})},
]){const detail=value('album.get',{albumId:'9',metadataLimit:30},[body]);assert.equal(detail.albumId,'9');assert.equal(detail.trackIds,undefined);assert.equal(detail.tracks,undefined);}
const emptyAlbum=value('album.get',{albumId:'9',includeTracks:true},[{code:200,album:{id:9,name:'Empty album',size:0},songs:[]}]);assert.deepEqual(emptyAlbum.trackIds,[]);assert.deepEqual(emptyAlbum.tracks,[]);
const sparseMetadata=value('album.get',{albumId:'9',metadataLimit:30},[{code:200,album:{id:9,name:'Sparse metadata',size:2},songs:[song(42),{...song(43),name:'   '}]}]);assert.deepEqual(sparseMetadata.trackIds,['42','43']);assert.deepEqual(sparseMetadata.tracks.map(track=>track.trackId),['42']);

const recommendedPlaylist={...playlist(),copywriter:'Recommendation from the source'};
const recommended=value('feed.discover',{},[{code:200,playlists:[recommendedPlaylist],more:false}]);
assert.equal(recommended.sections[0].items[0].playlist.subtitle,recommendedPlaylist.copywriter);
assert.equal(recommended.sections[0].items[0].playlist.creatorName,recommendedPlaylist.creator.nickname);

assert.equal(value('album.get',{albumId:'9'},[{code:200,album:{id:9,name:'Album',artists:[],size:2,publishTime:1700000000000},songs:[song()]}]).albumId,'9');
assert.equal(value('artist.get',{artistId:'8'},[{code:200,data:{artist:{id:8,name:'Artist',alias:['Alias']}}}]).artistId,'8');
assert.equal(value('account.get',{},[],anonymous),null);
const account=value('account.get',{},[profile]);assert.equal(account.accountId,'7');assert.equal(account.displayName,'Fixture user');
assert.equal(account.membership,null);
const vipProfile={...profile,profile:{...profile.profile,vipType:11}};
const vipRights={userId:7,now:1000,redVipLevel:7,redplus:{vipCode:300,expireTime:2000},associator:{vipCode:100,expireTime:3000}};
for(const [operation,params] of [['account.get',{}],['feature.invoke',{feature:'account',action:'accountProfile'}]]){
 const result=drive(operation,params,[vipProfile,{code:200,data:vipRights}]);
 assert.equal(result.requests.length,2);
 assert(result.requests[1].url.endsWith('/music-vip-membership/client/vip/info'));
 assert.equal(result.requests[1].errorResponse,true);
 assert.equal(JSON.parse(result.requests[1].body).userId,'7');
 assert.equal(result.result.result.membership.label,'黑胶 SVIP 7');
 assert(result.result.result.membership.iconUrl.endsWith('3f574fb88acef4c7e5bc441d2f12fd5b.png'));
 assert(result.result.result.membership.dynamicIconUrl.endsWith('11bb2079fc3623156679d27f9b99fcb4.webp'));
}
const expiredPlus={...vipRights,redplus:{vipCode:300,expireTime:999}};
assert.equal(value('account.get',{},[vipProfile,{code:200,data:expiredPlus}]).membership.label,'黑胶 VIP 7');
assert.equal(value('account.get',{},[vipProfile,{code:200,data:{...expiredPlus,associator:null}}]).membership,null);
for(const membershipReply of [{code:301},{code:200,data:{...vipRights,userId:8}},'invalid JSON']){
 const result=value('account.get',{},[vipProfile,membershipReply]);
 assert.equal(result.accountId,'7');
 assert.deepEqual(result.membership,{label:'VIP'});
}
const musicPackage={musicPackage:{vipCode:220,rights:true,iconUrl:'https://p1.music.126.net/package.png'}};
const membershipDetail=value('feature.invoke',{feature:'account',action:'accountDetail',parameters:{userId:'7'}},
 [{...profile,profile:{...profile.profile,vipRights:musicPackage}}]);
assert.deepEqual(membershipDetail.profile.membership,{label:'音乐包',iconUrl:musicPackage.musicPackage.iconUrl});
assert.equal(value('account.get',{},[{...vipProfile,profile:{...vipProfile.profile,vipRights:{associator:{vipCode:100,rights:false},redVipLevel:7}}}]).membership,null);
const liked=value('library.likedTracks',{limit:2},[profile,playlistCollection([playlist(10,7,5)]),{code:200,playlist:playlist()},{code:200,songs:[song()]}]);
assert.deepEqual(liked.items.map(v=>v.track.trackId),['42','42']);
const created=value('library.createdPlaylists',{limit:1},[profile,playlistCollection([playlist(10,7)])]);assert.equal(created.items[0].playlist.playlistId,'10');
const saved=value('library.savedPlaylists',{limit:1},[profile,playlistCollection([playlist(11,8)])]);assert.equal(saved.items[0].playlist.playlistId,'11');
assert.equal(value('track.liked',{trackId:'42'},[profile,{code:200,ids:[42]}]),true);
assert.deepEqual(value('track.liked',{trackId:'42',trackIds:['42','43']},[profile,{code:200,ids:[42]}]),{items:[{trackId:'42',liked:true},{trackId:'43',liked:false}]});
assert.equal(drive('track.liked',{trackId:'42',trackIds:['42']},[profile,{code:200,ids:[43]}]).result.error,'INVALID_RESPONSE');
assert.equal(value('track.like',{trackId:'42',liked:true},[profile,{code:200}]),true);
assert.equal(value('collection.saved',{type:'album',id:'9'},[profile,{code:200,isSub:true}]),true);
assert.equal(value('collection.save',{type:'album',id:'9',saved:true},[profile,{code:200}]),true);
assert.equal(value('collection.saved',{type:'playlist',id:'10'},[profile,{code:200,playlist:{...playlist(),subscribed:true}}]),true);
const privateList=drive('playlist.create',{title:'Private',privacy:true,type:'SHARED'},[profile,{code:200,playlist:playlist()}]);assert.equal(JSON.parse(privateList.requests[1].body).privacy,'10');assert.equal(JSON.parse(privateList.requests[1].body).type,'SHARED');
assert.equal(drive('playlist.delete',{playlistId:'10'},[profile,{code:200,playlist:playlist(10,8)}]).result.error,'UNAVAILABLE');
assert.equal(value('playlist.delete',{playlistId:'10'},[profile,{code:200,playlist:playlist()},{code:200}]),true);
assert.equal(drive('playlist.reorderTracks',{playlistId:'10',trackIds:['42','43']},[profile,{code:200,playlist:playlist()}]).result.error,'INVALID_RESPONSE');
const duplicatePage=value('playlist.tracks',{playlistId:'10',limit:2},[{code:200,playlist:playlist()},{code:200,songs:[song()]}]);assert.deepEqual(duplicatePage.items.map(v=>v.trackId),['42','42']);
const largePlaylistIds=Array.from({length:9816},(_,index)=>String(2000000000+index));
const largePlaylist={...playlist(),trackCount:largePlaylistIds.length,trackIds:largePlaylistIds.map(id=>({id})),tracks:[song(largePlaylistIds[0])]};
const largePlaylistDetail=drive('playlist.get',{playlistId:'10'},[{code:200,playlist:largePlaylist}]);
assert.equal(JSON.parse(largePlaylistDetail.requests[0].body).n,1);assert.equal(largePlaylistDetail.result.result.trackCount,9816);assert.equal(largePlaylistDetail.result.result.playlistId,'10');
const largePlaylistTail=drive('playlist.tracks',{playlistId:'10',offset:9800,limit:100},[{code:200,playlist:largePlaylist},{code:200,songs:largePlaylistIds.slice(9800).map(id=>song(id))}]);
assert.equal(JSON.parse(largePlaylistTail.requests[0].body).n,1);assert.deepEqual(JSON.parse(JSON.parse(largePlaylistTail.requests[1].body).c).map(value=>value.id),largePlaylistIds.slice(9800));assert.deepEqual(largePlaylistTail.result.result.items.map(value=>value.trackId),largePlaylistIds.slice(9800));assert.equal(largePlaylistTail.result.result.hasMore,false);
const publicAudio={code:200,data:[{id:42,code:200,url:'https://m10.music.126.net/audio.mp3',level:'exhigh',size:1024,expi:300,type:'mp3',md5:'fixture'}]};
const audio=value('playback.resolve',{trackId:'42',quality:'exhigh'},[publicAudio]);assert.equal(audio.quality,'exhigh');assert.equal(audio.cachePolicy,'ALLOW');assert.equal(audio.headers,undefined);
const audioHosts=['m7.music.126.net','m8.music.126.net','m10.music.126.net','m701.music.126.net','m704.music.126.net','m801.music.126.net','m803.music.126.net','m804.music.126.net','m999.music.126.net','edge.m803.music.126.net'];assert.deepEqual(manifest.permissions.network.filter(host=>host.includes('*')),['*.music.126.net']);assert(!manifest.permissions.network.some(host=>/\.music\.126\.net$/.test(host)&&host!=='*.music.126.net'));for(const host of audioHosts){const resource=value('playback.resolve',{trackId:'42',quality:'exhigh'},[{code:200,data:[{...publicAudio.data[0],url:'https://'+host+'/audio.mp3'}]}]);assert.equal(new URL(resource.uri).hostname,host);assert(hasNetworkGrant(host));assert.equal(resource.headers,undefined);}assert(hasNetworkGrant('p6.music.126.net'));assert(hasNetworkGrant('EDGE.M803.MUSIC.126.NET'));for(const host of ['music.126.net','m803.music.126.net.example','evil-music.126.net','m803.music.163.com','m803music.126.net','edge..music.126.net'])assert(!hasNetworkGrant(host));assert(hasNetworkGrant('interface3.music.163.com'));assert(!hasNetworkGrant('edge.interface3.music.163.com'));
const m803Lossless=drive('playback.resolve',{trackId:'469699517',quality:'jymaster'},[{code:200,data:[{id:469699517,code:200,url:'https://m803.music.126.net/fixture-469699517.flac',level:'lossless',size:37698764,expi:300,type:'flac'}]}]);
assert.equal(m803Lossless.requests.length,1);assert.equal(m803Lossless.result.error,undefined);assert.equal(m803Lossless.result.result.quality,'lossless');assert.equal(m803Lossless.result.result.contentLength,37698764);assert.equal(m803Lossless.result.result.mimeType,'audio/flac');assert.equal(new URL(m803Lossless.result.result.uri).hostname,'m803.music.126.net');assert(hasNetworkGrant(new URL(m803Lossless.result.result.uri).hostname));
const trial={code:200,data:[{...publicAudio.data[0],freeTrialInfo:{start:0,end:30}}]};assert.equal(drive('playback.resolve',{trackId:'42',quality:'standard'},[trial]).result.error,'UNAVAILABLE');
const privilegeAudio=value('playback.resolve',{trackId:'42',quality:'standard'},[{code:200,data:[{...publicAudio.data[0],freeTrialPrivilege:{resConsumable:true}}]}]);assert.equal(privilegeAudio.quality,'exhigh');
assert.equal(drive('playback.resolve',{trackId:'42',quality:'standard'},[{code:200,data:[{...publicAudio.data[0],code:undefined}]}]).result.error,'UNAVAILABLE');
const continuation=value('playback.resolve',{trackId:'42',quality:'jymaster'},()=>({code:200,data:[]}));assert.equal(continuation.nextCursor,'4');
const catalogQualities=[['standard','l',0],['exhigh','h',0],['lossless','sq',0],['hires','hr',4096],['jyeffect','je',131072],['sky','sk',262144],['jymaster','jm',65536],['dolby','dl',16384]];
for(const [quality,field,flag] of catalogQualities){
 for(const resource of [{br:320000},{fid:'9223372036854775806'},{size:1234}])assert.deepEqual(value('playback.qualities',{trackId:'42'},[{code:200,songs:[{...song(),[field]:resource}]}]),[quality]);
 if(flag)assert.deepEqual(value('playback.qualities',{trackId:'42'},[{code:200,songs:[song()],privileges:[{id:42,flag}]}]),[quality]);
}
const qualities=drive('playback.qualities',{trackId:'42'},[{code:200,songs:[{...song(),l:{br:128000},h:{size:1024},sq:{fid:1234}}],privileges:[{id:42,flag:4096|16384|65536|131072|262144}]}]);
assert.equal(qualities.requests.length,1);assert.equal(qualities.requests[0].sdkConfig.mode,'api');assert.equal(new URL(qualities.requests[0].url).pathname,'/api/v3/song/detail');assert(qualities.requests[0].headers['User-Agent'].includes('NeteaseMusic'));assert(qualities.requests[0].headers.Cookie.includes('os=android'));assert.deepEqual(JSON.parse(JSON.parse(qualities.requests[0].body).c),[{id:'42'}]);assert.deepEqual(qualities.result.result,catalogQualities.map(([quality])=>quality));assert.deepEqual(Object.keys(qualities.result.storage),['wireIdentity']);assert.equal(JSON.stringify(qualities.result).includes('https://'),false);
for(const resource of [null,{}, {br:0,fid:0,size:0},{br:-1,fid:'invalid',size:true}])assert.deepEqual(value('playback.qualities',{trackId:'42'},[{code:200,songs:[{...song(),l:resource}]}]),[]);
assert.deepEqual(value('playback.qualities',{trackId:'42'},[{code:200,songs:[song()],privileges:[{id:43,flag:65536}]}]),[]);assert.deepEqual(value('playback.qualities',{trackId:'42'},[{code:200,songs:[song(43)],privileges:[{id:42,flag:65536}]}]),[]);
assert.equal(drive('playback.qualities',{trackId:'42'},[{code:301}]).result.error,'AUTH_EXPIRED');assert.equal(drive('playback.qualities',{trackId:'42'},[{code:500}]).result.error,'UNAVAILABLE');
const alternateParams={feature:'playback',action:'alternateVersion',parameters:{trackId:'42'}};
const alternateData={originSong:alternateOrigin,type:4,rcmd:song(43),sp:{id:43,st:0,pl:320000,plLevel:'exhigh'}};
const alternate=drive('feature.invoke',alternateParams,[{code:200,data:alternateData}],{...anonymous,readOnlyStorage:true});
assert.equal(alternate.requests[0].url,'https://interface.music.163.com/api/song/copyright/rcmd');
assert.equal(alternate.requests[0].method,'POST');assert.equal(alternate.requests[0].sdkConfig.mode,'api');
assert.deepEqual(JSON.parse(alternate.requests[0].body),{songid:'42'});
assert.deepEqual(alternate.result,{result:value('catalog.track',{trackId:'43'},[{code:200,songs:[song(43)]}])});
assert.equal(value('feature.invoke',alternateParams,[{code:200,data:{...alternateData,rcmd:{...song(43),noCopyrightRcmd:{type:2}}}}]).hasAlternateVersion,undefined);
for(const data of [
 {originSong:alternateOrigin},
 {...alternateData,type:5},
 {...alternateData,originSong:song(44)},
 {...alternateData,rcmd:song(42)},
 {...alternateData,rcmd:song(0)},
 {...alternateData,rcmd:{...song(43),name:' '}},
 {...alternateData,rcmd:{...song(43),st:-200}},
 {...alternateData,sp:{...alternateData.sp,id:44}},
 {...alternateData,sp:{...alternateData.sp,st:-200}},
 {...alternateData,sp:{...alternateData.sp,pl:0}},
])assert.equal(value('feature.invoke',alternateParams,[{code:200,data}]),null);
assert.equal(value('feature.invoke',alternateParams,[{code:404}]),null);
const discovery=value('feed.discover',{limit:2},[{code:200,playlists:[playlist()],more:false}]);assert.equal(discovery.sections[0].items[0].playlist.playlistId,'10');
const home=value('feed.home',{limit:2},[{code:200,data:{blocks:[]}},{code:200,result:[{id:10,name:'Public list',picUrl:'https://p1.music.126.net/cover.jpg'}]}]);assert.equal(home.sections[0].items[0].playlist.playlistId,'10');
const conversations=value('feature.invoke',{feature:'messages',action:'privateConversations'},[{code:200,msgs:[{fromUser:{userId:9,nickname:'Sender'},toUser:{userId:7,nickname:'Fixture user'},lastMsg:JSON.stringify({msg:'Hello'}),lastMsgTime:123,newMsgCount:1}]}]);assert.equal(conversations[0].fromUser.id,'9');assert.equal(conversations[0].summary,'Hello');
const message=value('feature.invoke',{feature:'messages',action:'privateMessages',parameters:{userId:'9'}},['{"code":200,"msgs":[{"id":9223372036854775806,"time":1700000000000,"fromUser":{"userId":9},"msg":"{\\"msg\\":\\"quoted \\\\\\"1234567890123456789\\\\\\\"\\"}"}]}']);assert.equal(message[0].id,'9223372036854775806');assert.equal(message[0].time,1700000000000);
const losslessPayload='identifier 9223372036854775806 and "quoted" \\ slash';
const losslessBody=JSON.stringify({code:200,msgs:[{id:'LOSSLESS_ID',time:1700000000000,msg:JSON.stringify({msg:losslessPayload})}]}).replace('"LOSSLESS_ID"','9223372036854775806');
const lossless=value('feature.invoke',{feature:'messages',action:'privateMessages',parameters:{userId:'9'}},[losslessBody]);assert.equal(lossless[0].id,'9223372036854775806');assert.equal(lossless[0].payload.text,losslessPayload);
const fallback=drive('feature.invoke',{feature:'messages',action:'privateMessages',parameters:{userId:'9'}},[{code:500},{code:200,msgs:[]}]);assert.equal(fallback.requests[0].sdkConfig.mode,'weapi');assert.equal(fallback.requests[1].sdkConfig.mode,'eapi');assert.deepEqual(fallback.result.result,[]);
const contacts=value('feature.invoke',{feature:'messages',action:'messageContacts',parameters:{userId:'7',offset:100}},[{code:200,follow:[{userId:9,nickname:'User'},{userId:9,nickname:'User'}],more:true}]);assert.equal(contacts.contacts.length,1);assert.equal(contacts.nextOffset,102);assert.equal(contacts.hasMore,true);
const together=value('feature.invoke',{feature:'together',action:'listenTogetherPlayback',parameters:{roomId:'r'}},[{code:200,data:{playlist:{playMode:'LIST',displayList:{result:[{value:'42'},'-1',0,{id:{value:'43'}},{songId:'42'}]}},playCommand:{targetSongId:{value:'42'},formerSongId:{value:'-1'}}}}]);assert.deepEqual(together.songIds,['42','43']);assert.equal(together.command.targetSongId,'42');assert.equal(together.command.formerSongId,null);
const textMessage=value('feature.invoke',{feature:'online',action:'sendPrivateText',parameters:{message:'Hi',userIds:['9']}},[{code:200}]);assert.equal(textMessage,true);
const room={roomId:'room-1',creatorId:'7',roomUsers:[{userId:'7',nickname:'Fixture user'}]};
assert.equal(value('feature.invoke',{feature:'together',action:'listenTogetherStatus'},[{code:200,data:{inRoom:true,roomInfo:room}}]).room.id,'room-1');
assert.equal(value('feature.invoke',{feature:'together',action:'createListenTogetherRoom'},[{code:200,data:{roomInfo:room}}]).creatorId,'7');
assert.equal(value('feature.invoke',{feature:'together',action:'checkListenTogetherRoom',parameters:{roomId:'room-1'}},[{code:200,data:{joinable:false,copywriting:'Closed'}}]).second,'Closed');
const command=drive('feature.invoke',{feature:'together',action:'reportListenTogetherCommand',parameters:{roomId:'room-1',command:'Previous',targetSongId:'42',clientSequence:2}},[{code:200}]);assert.equal(JSON.parse(JSON.parse(command.requests[0].body).commandInfo).commandType,'PREV');
const match=value('feature.invoke',{feature:'recognition',action:'match',parameters:{fingerprint:'fixture',duration:3}},[{code:200,data:{result:[{song:alternateOrigin,startTime:1000}]}}],anonymous);assert.equal(match[0].id,'42');assert.equal(match[0].hasAlternateVersion,true);
const rawTokenContext={...clone(signed),config:{cookie:'padded-token==',sessionType:'mobile'}};const rawTokenRequest=clone(plugin['account.get']({},rawTokenContext));assert(rawTokenRequest.request.headers.Cookie.includes('MUSIC_U=padded-token=='));
for(const tokenValue of ['padded-token==','token=with-padding==']){
 const context={...clone(anonymous),storage:{cookie:tokenValue,credentialOwner:tokenValue,sessionType:'Mobile'}};
 assert(clone(plugin['account.get']({},context)).request.headers.Cookie.includes('MUSIC_U='+tokenValue));
}
function assertSignedOutStorage(storage){
 const context={...clone(signed),storage};
 assert.equal(value('account.get',{},[],context),null);
 assert.deepEqual(value('feature.invoke',{feature:'login',action:'sessionState'},[],context),{authenticated:false,kind:null});
 assert.equal(drive('feature.invoke',{feature:'login',action:'exportSession'},[],context).result.error,'AUTH_REQUIRED');
}
for(const storage of [{cookie:'URS_APPID=installation'},{cookie:'serverHint=device'},
 {credentialOwner:''},{cookie:'serverHint=device',credentialOwner:''},{cookie:'MUSIC_U=stale; URS_APPID=device',credentialOwner:''}]){
 assertSignedOutStorage(storage);
}
for(const [context,setCookies] of [
 [signed,['MUSIC_U=; Max-Age=0','URS_APPID=installation']],
 [anonymous,['serverHint=device']],
]){
 const response={code:200,result:{songCount:0},setCookies};
 const saved=drive('catalog.search',trackSearchParams,[response],context).result.storage;
 assert.equal(saved.credentialOwner,'');
 assert(saved.cookie.split('; ').includes('MUSIC_U='));
 assertSignedOutStorage(saved);
}
const refreshed=drive('account.get',{},[{...profile,setCookies:['MUSIC_U=refreshed; Path=/; HttpOnly','__csrf=fixture-csrf; Path=/']}]);assert.equal(refreshed.result.storage.cookie,'MUSIC_U=refreshed; __csrf=fixture-csrf');
assert.equal(value('feature.invoke',{feature:'login',action:'logout'},[],signed),true);
assert.equal(drive('feature.invoke',{feature:'messages',action:'sendPrivateText',parameters:{userIds:['9'],message:'Hello'}},[],anonymous).result.error,'AUTH_REQUIRED');
assert.equal(drive('feature.invoke',{feature:'online',action:'requestArbitraryHttpPath',parameters:{path:'/api/private'}},[]).result.error,'UNSUPPORTED');
assert.equal(drive('catalog.track',{trackId:'../../unsafe'},[]).result.error,'INVALID_RESPONSE');
assert.equal(drive('catalog.track',{trackId:'42'},[{code:301}]).result.error,'AUTH_EXPIRED');
const accountFallback=drive('account.get',{},[{code:404},profile]);assert.equal(accountFallback.requests[0].sdkConfig.mode,'eapi');assert(accountFallback.requests[0].url.includes('/w/nuser/account/get'));assert.equal(accountFallback.result.result.accountId,'7');
// Verified account identity is supplied by the host; the source never caches a profile.
const verifiedAccount=drive('library.savedAlbums',{},[profile,{code:200,data:[],count:0,hasMore:false}]);assert.equal(verifiedAccount.requests.length,2);
for(const key of ['userId','accountKey','profile'])assert.equal(verifiedAccount.result.storage[key],undefined);
const verifiedContext={...clone(signed),account:{userId:'7'},storage:{cookie:signed.config.cookie}};
for(const [operation,parameters,reply,path] of [
 ['library.savedAlbums',{cursor:'30'},{code:200,data:[],count:0,hasMore:false},'/album/sublist'],
 ['library.createdPlaylists',{}, playlistCollection([]),'/user/playlist/create'],
 ['library.savedPlaylists',{cursor:JSON.stringify({rawOffset:100,skip:0})},{code:200,playlist:[],more:false},'/user/playlist'],
 ['library.followedArtists',{}, {code:200,data:[],hasMore:false},'/artist/sublist'],
 ['track.liked',{trackIds:['42']},{code:200,ids:['42']},'/song/like/check'],
 ['collection.saved',{type:'album',id:'9'},{code:200,isSub:true},'/album/detail/dynamic']
]){const reused=drive(operation,parameters,[reply],verifiedContext);assert.equal(reused.result.error,undefined);assert.equal(reused.requests.length,1);assert(new URL(reused.requests[0].url).pathname.endsWith(path));if(path==='/user/playlist')assert.equal(JSON.parse(reused.requests[0].body).uid,'7');}
const explicitRefresh=drive('account.get',{},[{...profile,profile:{...profile.profile,nickname:'Refreshed profile'}}],verifiedContext);assert.equal(explicitRefresh.requests.length,1);assert(new URL(explicitRefresh.requests[0].url).pathname.endsWith('/account/get'));assert.equal(explicitRefresh.result.result.displayName,'Refreshed profile');
const switchedIdentity=drive('library.createdPlaylists',{},[playlistCollection([])],{...clone(verifiedContext),account:{userId:'8'},storage:{cookie:'MUSIC_U=replacement-session'}});assert.equal(switchedIdentity.requests.length,1);assert.equal(JSON.parse(switchedIdentity.requests[0].body).userId,'8');assert.equal(switchedIdentity.result.storage.accountKey,undefined);
const pendingRead=clone(plugin['library.createdPlaylists']({},clone(verifiedContext)));
assert.equal(clone(plugin.onResponse('library.createdPlaylists',{status:0,body:'',error:'NETWORK'},clone(pendingRead.state),clone(verifiedContext))).error,'NETWORK');
for(const response of [{status:200,body:'{"code":301}'},{status:401,body:'{"code":401}'}])assert.equal(clone(plugin.onResponse('library.createdPlaylists',response,clone(pendingRead.state),clone(verifiedContext))).error,'AUTH_EXPIRED');
for(const sessionType of ['mobile','web']){
 const context={...verifiedContext,config:{...verifiedContext.config,sessionType}};
 for(const [operation,kind,expected] of [['library.createdPlaylists','create','10'],['library.savedPlaylists','collect','11'],['library.likedTracks','create','10']]){
  const loaded=drive(operation,{metadataOnly:true},request=>{
   const path=new URL(request.url).pathname;
   if(path.endsWith('/user/playlist'))return {code:200};
   if(path.endsWith('/playlist/detail'))return {code:200,playlist:playlist(10,7,5)};
   assert(path.endsWith('/user/playlist/'+kind));
   if(request.sdkConfig.mode==='weapi')return '<html>Unexpected upstream response</html>';
   const fields=JSON.parse(request.body);
   assert.equal(fields.userId,'7');
   assert.equal(fields.includeRedHeart,'true');
   if(sessionType==='web')assert.equal(fields.header.os,'pc');
   else assert.equal(fields.header,'{}');
   return playlistCollection([kind==='collect'?playlist(11,8):playlist(10,7,5)]);
  },context);
  assert.equal(loaded.result.error,undefined);
  assert.deepEqual(loaded.requests.slice(0,2).map(request=>request.sdkConfig.mode),['weapi','eapi']);
  assert.equal(loaded.result.result.playlistId??loaded.result.result.items[0].playlist.playlistId,expected);
 }
}
const combinedFallback=drive('library.savedPlaylists',{limit:1},[{code:404},{code:404},{code:200,playlist:[playlist(11,8)],more:true}],verifiedContext);
assert.deepEqual(combinedFallback.requests.map(request=>new URL(request.url).pathname),['/weapi/user/playlist/collect','/eapi/user/playlist/collect','/weapi/user/playlist']);
assert.equal(combinedFallback.result.result.items[0].playlist.playlistId,'11');
assert.deepEqual(JSON.parse(combinedFallback.result.result.nextCursor),{rawOffset:1,skip:0});
const scopedFirst=value('library.savedPlaylists',{limit:1},[playlistCollection([playlist(11,8)],true)],verifiedContext);
assert.deepEqual(JSON.parse(scopedFirst.nextCursor),{scoped:true,rawOffset:1,skip:0});
const scopedNext=drive('library.savedPlaylists',{limit:1,cursor:scopedFirst.nextCursor},[{code:200},playlistCollection([playlist(12,8)])],verifiedContext);
assert.deepEqual(scopedNext.requests.map(request=>[new URL(request.url).pathname,JSON.parse(request.body).offset]),[['/weapi/user/playlist/collect','1'],['/eapi/user/playlist/collect','1']]);
assert.equal(scopedNext.result.result.items[0].playlist.playlistId,'12');
const resumedLibrary=drive('library.savedPlaylists',{cursor:'{"rawOffset":100,"skip":0}',limit:1},
 [{code:200,playlist:[],more:true},{code:200,playlist:[playlist(10,7)],more:true},{code:200,playlist:[playlist(11,8)],more:false}],verifiedContext);
assert.deepEqual(resumedLibrary.requests.map(request=>[request.sdkConfig.mode,JSON.parse(request.body).offset]),[['weapi',100],['eapi',100],['eapi',101]]);
assert.equal(resumedLibrary.result.result.items[0].playlist.playlistId,'11');
assert.equal(drive('library.createdPlaylists',{},[{code:200},{code:200,playlist:{}},{code:200},{code:200,playlist:{}}],verifiedContext).result.error,'INVALID_RESPONSE');
assert.equal(drive('library.savedPlaylists',{cursor:scopedFirst.nextCursor},[{},{}],verifiedContext).requests.length,2);
const diagnosticOperation='library.createdPlaylists';
let diagnosticFrame=plugin[diagnosticOperation]({},verifiedContext);
for(const [reply,expected] of [
 ['<html>private response message</html>',{reason:'invalid-json'}],
 ['{"code":404,"message":"private response message"}',{reason:'api-error',apiCode:404}],
 ['{"code":200,"playlist":{}}',{reason:'invalid-playlist-list',apiCode:200}],
 ['{"code":200,"playlist":[],"more":true}',{reason:'empty-playlist-page',apiCode:200}],
]){
 diagnosticFrame=plugin.onResponse(diagnosticOperation,{status:200,body:reply},diagnosticFrame.state,verifiedContext);
 assert.deepEqual(clone(diagnosticFrame.diagnostic),expected);
}
assert.equal(diagnosticFrame.error,'INVALID_RESPONSE');
const missingLibraryIndex=drive('library.likedTracks',{metadataOnly:true},[
 playlistCollection([playlist(10,7,5)]),{code:200,playlist:{...playlist(),trackIds:null}},
],verifiedContext);
assert.deepEqual(missingLibraryIndex.result.diagnostic,{reason:'missing-track-index'});
assert.deepEqual(value('feature.invoke',{feature:'login',action:'exportSession'},[],signed),{label:'MUSIC_U',value:'fixture-session'});assert.equal(drive('feature.invoke',{feature:'login',action:'exportSession'},[],anonymous).result.error,'AUTH_REQUIRED');
assert.deepEqual(value('feature.invoke',{feature:'login',action:'sessionState'},[],signed),{authenticated:true,kind:'mobile'});assert.deepEqual(value('feature.invoke',{feature:'login',action:'sessionState'},[],anonymous),{authenticated:false,kind:null});
const loggedOut={...signed,storage:{cookie:''}};assert.equal(value('account.get',{},[],loggedOut),null);
function flow(action,parameters,respond,effect,initial=signed,observe=()=>{}){
 let context=clone(initial),argumentsValue={feature:Object.keys(manifest.features).find(feature=>manifest.features[feature].includes(action)),action,parameters:clone(parameters)},result=clone(plugin['feature.invoke'](argumentsValue,context)),requests=[],effects=[],hops=0;
 for(let count=0;count<30;count++){
  assert.equal(result.error,undefined,'Flow '+action+' error '+JSON.stringify(result));observe(result,context);
  if(result.request){assert(hops++<4,'Flow segment must retain HTTP bound');requests.push(result.request);const response=respond(result.request,result.state,requests.length-1);result=clone(plugin.onResponse('feature.invoke',clone(response),clone(result.state),context));continue;}
  context.storage=clone(result.storage||context.storage);
  if(result.result?.hostEffect){effects.push(result.result.hostEffect);const reply=result.result.hostEffect.type==='source.continue'?null:effect(result.result.hostEffect,effects.length-1);argumentsValue={feature:argumentsValue.feature,action,parameters:{...clone(parameters),$continuation:{state:result.result.continuation,effect:reply?.ok===false?reply:{ok:true,result:reply},token:'host-bound-token'}}};context.secureRandomBase64=Buffer.alloc(256,effects.length+1).toString('base64');result=clone(plugin['feature.invoke'](argumentsValue,context));hops=0;continue;}
  return {result:result.result,storage:context.storage,requests,effects};
 }
 assert.fail('Unbounded feature flow');
}
const entropy={...clone(signed),secureRandomBase64:Buffer.alloc(256,1).toString('base64')};
// Each podcast phase must advance without re-entering its original feature action.
const podcastCategory={id:1,name:'Music'},podcastFeatured={id:2,name:'Featured',programCount:1},podcastPersonalized={id:3,name:'Personalized'};
const podcastHomePaths=['/djradio/category/get','/djradio/recommend/v1','/djradio/personalize/rcmd'];
function podcastHomeResponse(request,state,index,empty=false){
 assert(new URL(request.url).pathname.endsWith(podcastHomePaths[index]),'Podcast home must advance to the next endpoint');
 return {status:200,body:JSON.stringify(index===0?{code:200,categories:empty?[]:[podcastCategory]}:index===1?{code:200,djRadios:empty?[]:[podcastFeatured]}:{code:200,data:empty?[]:[podcastPersonalized]})};
}
const podcastHome=flow('podcastHome',{},podcastHomeResponse,()=>assert.fail('Podcast home needs no external host effect'),entropy);
assert.equal(podcastHome.requests.length,3);assert.equal(podcastHome.effects.length,0);
assert.equal(podcastHome.result.categories[0].id,'1');assert.equal(podcastHome.result.featured[0].id,'2');assert.equal(podcastHome.result.personalized[0].id,'3');
const emptyPodcastHome=flow('podcastHome',{},(request,state,index)=>podcastHomeResponse(request,state,index,true),()=>assert.fail('Empty home must still terminate'),entropy);
assert.deepEqual(emptyPodcastHome.result,{categories:[],featured:[],personalized:[]});assert.equal(emptyPodcastHome.requests.length,3);assert.equal(emptyPodcastHome.effects.length,0);
let seedPodcastBoundary=true;
const continuedPodcastHome=flow('podcastHome',{},podcastHomeResponse,()=>assert.fail('Only the internal request continuation is allowed'),entropy,frame=>{
 // Exercise a response at the existing four-request boundary without adding HTTP calls.
 if(seedPodcastBoundary&&frame.request){frame.state.segmentRequests=4;seedPodcastBoundary=false;}
});
assert.deepEqual(continuedPodcastHome.result,podcastHome.result);assert.equal(continuedPodcastHome.requests.length,3);
assert.deepEqual(continuedPodcastHome.effects.map(effect=>effect.type),['source.continue']);
const podcastProgram={id:10,name:'Episode',radio:{id:9,name:'Podcast'},mainSong:{id:42},duration:1000};
const podcastDetail=flow('podcastDetail',{id:'9',limit:1},(request,state,index)=>{
 assert(new URL(request.url).pathname.endsWith(index===0?'/djradio/v2/get':'/dj/program/byradio'));
 return {status:200,body:JSON.stringify(index===0?{code:200,data:{id:9,name:'Podcast',programCount:2}}:{code:200,programs:[podcastProgram],count:2,more:true})};
},()=>assert.fail('Podcast detail needs no external host effect'),entropy);
assert.equal(podcastDetail.requests.length,2);assert.equal(podcastDetail.effects.length,0);assert.equal(podcastDetail.result.podcast.id,'9');
assert.equal(podcastDetail.result.programs[0].id,'10');assert.equal(podcastDetail.result.hasMore,true);assert.equal(podcastDetail.result.nextOffset,1);
const fallbackPodcastDetail=flow('podcastDetail',{id:'9',limit:1},(request,state,index)=>{
 assert(new URL(request.url).pathname.endsWith(index<2?'/djradio/v2/get':'/dj/program/byradio'));
 if(index===0)return {status:503,body:'unavailable'};
 if(index===1)assert.equal(request.sdkConfig.mode,'eapi');
 return {status:200,body:JSON.stringify(index===1?{code:200,data:{id:9,name:'Podcast',programCount:2}}:{code:200,programs:[podcastProgram],count:2,more:true})};
},()=>assert.fail('Read fallback must not loop through host effects'),entropy);
assert.equal(fallbackPodcastDetail.requests.length,3);assert.equal(fallbackPodcastDetail.effects.length,0);assert.deepEqual(fallbackPodcastDetail.result,podcastDetail.result);
const bindingsAccount=flow('bindings',{},(request,state,index)=>{
 assert(new URL(request.url).pathname.endsWith(index===0?'/nuser/account/get':'/user/bindings/7'));
 return {status:200,body:JSON.stringify(index===0?profile:{code:200,bindings:[{type:1,tokenJsonStr:'{"nickname":"Bound account"}'}]})};
},()=>assert.fail('Bindings account resolution needs no host effect'),entropy);
assert.equal(bindingsAccount.requests.length,2);assert.equal(bindingsAccount.result[0].displayName,'Bound account');
const cancelledPodcastContext=clone(entropy),cancelledPodcastRequest=clone(plugin['feature.invoke']({feature:'podcasts',action:'podcastHome',parameters:{}},cancelledPodcastContext));
cancelledPodcastRequest.state.segmentRequests=4;
const cancelledPodcastPlan=clone(plugin.onResponse('feature.invoke',podcastHomeResponse(cancelledPodcastRequest.request,cancelledPodcastRequest.state,0),cancelledPodcastRequest.state,cancelledPodcastContext));
assert.equal(cancelledPodcastPlan.result.hostEffect.type,'source.continue');cancelledPodcastContext.storage=cancelledPodcastPlan.storage;
const cancelledPodcast=clone(plugin['feature.invoke']({feature:'podcasts',action:'podcastHome',parameters:{$continuation:{state:cancelledPodcastPlan.result.continuation,effect:{ok:false,code:'CANCELLED'},token:'host-bound-token'}}},cancelledPodcastContext));
assert.deepEqual(cancelledPodcast.result,{status:'cancelled',code:'CANCELLED'});assert.equal(cancelledPodcast.request,undefined);
assert(!Object.keys(cancelledPodcast.storage).some(key=>key.startsWith('pending:podcasts:podcastHome:')));
const security={checkToken:'proof',headerAntiCheatToken:'header-proof',ydDeviceToken:'device-proof',deviceId:'private-device',sDeviceId:'registered-device',securityCookies:{nmcid:'sdk-cid',nmdi:'sdk-di',nmtid:'sdk-tid'}};
const password=flow('loginWithMobilePassword',{phone:'13800000000',countryCode:'86',password:'password'},request=>{
 const payload=JSON.parse(request.body);
 if(request.sdk==='netease.urs'){assert.equal(payload.parameters.product,'music');return {status:200,body:JSON.stringify({code:200,data:{appId:'fixture-app-id'}})};}
 assert.equal(payload.password,'5f4dcc3b5aa765d61d8327deb882cf99');assert.equal(payload.phone,'13800000000');
 return {status:200,body:JSON.stringify(profile),setCookies:['MUSIC_U=new-session; Path=/','MUSIC_A=mobile-anon; Path=/','__csrf=mobile-csrf; Path=/'],headers:{'X-Refresh-Token':'mobile-refresh'}};
},effect=>{assert.equal(effect.type,'sdk.call');assert.equal(effect.parameters.name,'netease.securityHeaders');return security;},anonymous);
assert.equal(password.result.id,'7');assert(password.storage.cookie.includes('MUSIC_U=new-session'));assert.equal(password.storage.csrf,'mobile-csrf');assert.equal(password.storage.musicA,'mobile-anon');assert.equal(password.storage.refreshToken,'mobile-refresh');assert.equal(password.storage.sessionType,'Mobile');assert(!Object.values(password.storage).some(value=>String(value).includes('password')));
let smsSends=0,outgoingSmsFinal,outgoingSmsContext;
const sms=flow('requestMobileSmsCode',{phone:'13800000000',countryCode:'86'},request=>{
 const path=new URL(request.url).pathname;
 if(path.endsWith('/ini'))return {status:200,body:'{"code":200,"data":{"appId":"fixture-app-id"}}'};
 if(path.endsWith('/send'))return {status:200,body:JSON.stringify(++smsSends===1?{code:12010,data:{captchaType:'1'}}:{code:12020,data:{upCode:'10690000',upMessage:'fixture outgoing proof'}})};
 if(path.endsWith('/check'))return {status:200,body:'{"code":200,"data":{"token":"private-urs-token"}}'};
 if(path.endsWith('/login/cellphone')){const body=JSON.parse(request.body);assert.equal(body.ursToken,'private-urs-token');return {status:200,body:JSON.stringify(profile),setCookies:['MUSIC_U=sms-session; Path=/']};}
 assert.fail('Unexpected SMS endpoint '+path);
},effect=>{
 if(effect.type==='sms.compose'){assert.equal(effect.parameters.destination,'10690000');return {launched:true};}
 if(effect.parameters.name==='netease.ursCaptcha')return 'validated-captcha';
 assert.equal(effect.parameters.name,'netease.securityHeaders');return security;
},entropy,(frame,context)=>{
 if(frame.state?.step==='mobileFinal'){
  outgoingSmsFinal=clone(frame);
  outgoingSmsContext=clone(context);
 }
});
assert.equal(sms.result.id,'7');assert(sms.storage.cookie.includes('MUSIC_U=sms-session'));assert.equal(sms.storage.ursLoginToken,undefined);assert.equal(sms.storage.ursUpSmsChallenge,undefined);
const unconfirmedQr=value('feature.invoke',{feature:'login',action:'qrStatus',parameters:{key:'pending'}},[{code:801}],signed);assert.equal(unconfirmedQr.authenticated,false);
const pcQr=flow('authorizePcQrLogin',{key:'pc-key'},request=>{const path=new URL(request.url).pathname;if(path.endsWith('/nuser/account/get'))return {status:200,body:JSON.stringify(profile)};const body=JSON.parse(request.body);assert.equal(body.userid,'7');assert.equal(body.type,'2');assert.equal(body.checkToken,'proof');return {status:200,body:'{"code":200}'};},()=>security,entropy);assert.equal(pcQr.result,true);assert.equal(pcQr.requests.length,2);
const cloud=flow('uploadCloudSong',{},(request,state)=>{
 const path=new URL(request.url).pathname;
 let body;
 if(path.endsWith('/cloud/upload/check'))body={code:200,needUpload:true,songId:0};
 else if(path.endsWith('/nos/token/alloc')){const sent=JSON.parse(request.body);body={code:200,result:sent.bucket?{objectKey:'object.flac',token:'private-nos-token'}:{resourceId:'resource-1'}};}
 else if(path==='/lbs')body={upload:['https://nosup-jd1.127.net']};
 else if(path.endsWith('/upload/cloud/info/v2'))body={code:200,songId:42};
 else if(path.endsWith('/cloud/pub/v2'))body={code:200};
 else assert.fail('Unexpected cloud endpoint '+path);
 return {status:200,body:JSON.stringify(body)};
},effect=>{
 if(effect.type==='files.pick')return {handle:'granted-file',fileName:'Fixture.flac',size:1024,md5:'a'.repeat(32),durationMs:180000};
 assert.equal(effect.type,'files.upload');assert.equal(effect.parameters.url,'https://nosup-jd1.127.net/jd-musicrep-privatecloud-audio-public/object.flac?offset=0&complete=true&version=1.0');assert.equal(effect.parameters.headers['x-nos-token'],'private-nos-token');return {status:200,body:'{"offset":1024}'};
},entropy);
assert.deepEqual(cloud.result,{status:'completed',songId:'42'});assert.equal(cloud.effects.length,2);assert(!JSON.stringify(cloud.result).includes('private-nos-token'));
const cancelled=flow('uploadCloudSong',{},()=>assert.fail('Cancelled picker must not make HTTP request'),()=>({ok:false,code:'CANCELLED'}),entropy);assert.equal(cancelled.result.status,'cancelled');
const sceneRadio=drive('feature.invoke',{feature:'discovery',action:'personalRadio',parameters:{mode:'SCENE_RCMD',subMode:'WORK',unplaySongIds:'[42,43]',fmCascadeModeStr:'scene-state'}},[{code:200,data:[]}]);assert.equal(sceneRadio.requests[0].sdkConfig.mode,'eapi');assert.deepEqual((({header,e_r,...body})=>body)(JSON.parse(sceneRadio.requests[0].body)),{mode:'SCENE_RCMD',entranceType:'newframework_daily_recommend_mix',limit:'3',openAidj:'false',unplaySongIds:'["42","43"]',subMode:'WORK',fmCascadeModeStr:'scene-state'});
const similarRadio=drive('feature.invoke',{feature:'discovery',action:'personalRadio',parameters:{similar:true,sourceIds:'[42]',unplaySonIds:'[]'}},[{code:200,data:[]}]);assert.equal(similarRadio.requests[0].sdkConfig.mode,'weapi');assert.equal(JSON.parse(similarRadio.requests[0].body).unplaySonIds,'[]');
const shuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42',alg:'fixture'}},[{code:200,data:{songIds:[{id:42,alg:'fixture'}],songData:[song()],privileges:[]}}]);assert.equal(shuffle.requests[0].url,'https://interface.music.163.com/eapi/playlist/random/list/get');assert.equal(shuffle.requests[0].sdkConfig.mode,'eapi');assert.deepEqual((({header,e_r,...body})=>body)(JSON.parse(shuffle.requests[0].body)),{playlistId:10,songId:42,alg:'fixture'});assert.deepEqual(shuffle.result.result.order,['42']);assert.equal(shuffle.result.result.tracks[0].trackId,'42');assert.deepEqual(Object.keys(shuffle.result.result).sort(),['order','tracks','unavailable']);
for(const alg of [undefined,null,'']){const defaultShuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42',alg}},[{code:200,data:{songIds:[{id:42}]}}]);assert.deepEqual((({header,e_r,...body})=>body)(JSON.parse(defaultShuffle.requests[0].body)),{playlistId:10,songId:42,alg:''});}
const largeIdShuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'9007199254740993',songId:'9223372036854775806'}},[{code:200,data:{songIds:[{id:42}]}}]);assert(largeIdShuffle.requests[0].body.includes('\"playlistId\":9007199254740993,'));assert(largeIdShuffle.requests[0].body.includes('\"songId\":9223372036854775806,'));
const nativeWebShuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:200,data:{songIds:[{id:42}]}}],{...clone(signed),config:{cookie:'MUSIC_U=web-shuffle-session',sessionType:'web',deviceId:'retained-device'}});
const nativeWebPayload=JSON.parse(nativeWebShuffle.requests[0].body);assert.deepEqual((({header,e_r,...body})=>body)(nativeWebPayload),{playlistId:10,songId:42,alg:''});assert.equal(nativeWebPayload.header.os,'pc');assert.equal(nativeWebPayload.header.MUSIC_U,'web-shuffle-session');assert.equal(nativeWebPayload.header.deviceId,'retained-device');assert.equal(nativeWebPayload.e_r,false);assert(nativeWebShuffle.requests[0].headers['User-Agent'].includes('NeteaseMusicDesktop/3.0.18.203152'));assert(nativeWebShuffle.requests[0].headers['X-Real-IP']);assert.equal(shuffle.requests[0].headers['x-os'],'android');assert.equal(shuffle.requests[0].headers['X-Real-IP'],undefined);
for(const data of [undefined,null,{}, {songIds:null},{songIds:'[{"id":42}]'},{songIds:{}},{songIds:[null]},{songIds:[{id:-1},{id:42}]}]){const rejectedShuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:200,data}]);assert.equal(rejectedShuffle.result.error,'INVALID_RESPONSE');}
for(const songIds of [undefined,null,[]]){
 const fromSongData=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:200,data:{songIds,songData:[song(43),song(42)],privileges:[{id:43,st:-200},{id:42,pl:320000}]}}]);
 assert.equal(fromSongData.requests.length,1);assert.deepEqual(fromSongData.result.result.order,['43','42']);assert.deepEqual(fromSongData.result.result.tracks.map(track=>track.trackId),['43','42']);assert.deepEqual(fromSongData.result.result.unavailable,['43']);
}
for(const data of [
 {songIds:null,songData:[song()],privileges:null},
 {songIds:null,songData:[song()],privileges:{}},
 {songIds:null,songData:'[]',privileges:[]},
 {songIds:'[]',songData:[song()],privileges:[]},
 {songIds:[],songData:[null],privileges:[]},
 {songIds:[],songData:[{id:-1},song()],privileges:[]},
 {songIds:[],songData:[{songId:42}],privileges:[]},
 {songIds:[],songData:[song()],privileges:[null]}
])assert.equal(drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:200,data}]).result.error,'INVALID_RESPONSE');
const idsRemainAuthoritative=value('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:200,data:{songIds:[{id:42},{id:43}],songData:[song(43),song(42)],privileges:[]}}]);assert.deepEqual(idsRemainAuthoritative.order,['42','43']);
const songDataOrder=Array.from({length:40},(_,index)=>String(2000-index)),completeSongDataOrder=value('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:200,data:{songIds:[],songData:songDataOrder.map(id=>song(id)),privileges:[]}}]);assert.deepEqual(completeSongDataOrder.order,songDataOrder);assert.deepEqual(completeSongDataOrder.tracks.map(track=>track.trackId),songDataOrder.slice(0,30));
const emptyAllServerData=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},Array.from({length:3},()=>({code:200,data:{songIds:[],songData:[],privileges:[]}})));assert.equal(emptyAllServerData.result.error,'UNAVAILABLE');assert.equal(emptyAllServerData.requests.length,3);
const emptyShuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:200,data:{songIds:[]}},{code:200,data:{songIds:[]}},{code:200,data:{songIds:[]}}]);assert.equal(emptyShuffle.result.error,'UNAVAILABLE');
const completeShuffleIds=Array.from({length:9816},(_,index)=>String(2000000000+index));
const completeShuffle=value('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:200,data:{songIds:completeShuffleIds.map(id=>({id})),songData:completeShuffleIds.slice(0,1001).map(id=>({...song(id),name:'Long multilingual song title 歌曲标题 '.repeat(3),ar:[{id:8,name:'Long multilingual artist 艺术家 '.repeat(2)}],al:{id:9,name:'Long multilingual album 专辑 '.repeat(2),picUrl:'https://p1.music.126.net/fixture-artwork-cover-12345678901234567890.jpg?param=720y720'}})),privileges:[{id:'2501',st:-200},{id:'2500',pl:0},{id:'2499',pl:0,playMaxBrLevel:'none'},{id:'2498',pl:0,playMaxBrLevel:'standard'},{id:'2497',playMaxBrLevel:'none'}]}}]);
assert.deepEqual(completeShuffle.order,completeShuffleIds);assert.deepEqual(completeShuffle.tracks.map(value=>value.trackId),completeShuffleIds.slice(0,30));assert.deepEqual(completeShuffle.unavailable,['2501','2500','2499']);assert(Buffer.byteLength(JSON.stringify(completeShuffle),'utf8')<256*1024);
const likedShuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'',songId:'42',collection:'LIKED_TRACKS'}},[profile,{code:200,playlist:[playlist(100,8,5)],more:true},{code:200,playlist:[playlist(200,7,5)],more:false},{code:200,data:{songIds:[{id:42},{id:43}],songData:[song()],privileges:[]}}]);
assert.deepEqual(likedShuffle.result.result.order,['42','43']);assert.equal(JSON.parse(likedShuffle.requests[2].body).offset,1);assert.equal(JSON.parse(likedShuffle.requests[3].body).playlistId,200);assert.equal(likedShuffle.requests[3].sdkConfig.mode,'eapi');
const missingLikedShuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'',songId:'42',collection:'LIKED_TRACKS'}},[profile,{code:200,playlist:[playlist(100,8,5)],more:false}]);assert.equal(missingLikedShuffle.result.error,'NOT_FOUND');
const cachedLikedContext={...signed,account:{userId:'7'}};
const cachedLikedShuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'',songId:'42',collection:'LIKED_TRACKS'}},[{code:200,playlist:[playlist(200,7,5)]},{code:200,data:{songIds:[{id:42}],songData:[],privileges:[]}}],cachedLikedContext);assert.equal(new URL(cachedLikedShuffle.requests[0].url).pathname,'/weapi/user/playlist');assert.deepEqual(cachedLikedShuffle.result.result.order,['42']);
const continuedLikedShuffle=flow('cloudShuffle',{playlistId:'',songId:'42',collection:'LIKED_TRACKS'},request=>{const path=new URL(request.url).pathname,body=JSON.parse(request.body);if(path.endsWith('/nuser/account/get'))return {status:200,body:JSON.stringify(profile)};if(path.endsWith('/user/playlist'))return {status:200,body:JSON.stringify({code:200,playlist:[playlist(100+body.offset,body.offset===3?7:8,5)],more:body.offset<3})};assert.equal(request.url,'https://interface.music.163.com/eapi/playlist/random/list/get');assert.equal(body.playlistId,103);assert.equal(body.songId,42);assert.equal(request.sdkConfig.mode,'eapi');assert.equal(body.alg,'');assert(!('csrf_token'in body));return {status:200,body:JSON.stringify({code:200,data:{songIds:[{id:42},{id:43}],songData:[],privileges:[]}})};},()=>assert.fail('Shuffle has no interactive effect'));
assert.deepEqual(continuedLikedShuffle.result.order,['42','43']);assert(continuedLikedShuffle.effects.some(effect=>effect.type==='source.continue'));
const continuedLargeNative=flow('cloudShuffle',{playlistId:'',songId:'9223372036854775806',collection:'LIKED_TRACKS'},request=>{const path=new URL(request.url).pathname,body=JSON.parse(request.body);if(path.endsWith('/nuser/account/get'))return {status:200,body:JSON.stringify(profile)};if(path.endsWith('/user/playlist'))return {status:200,body:JSON.stringify({code:200,playlist:[playlist(body.offset===2?'9007199254740993':100+body.offset,body.offset===2?7:8,5)],more:body.offset<2})};assert.equal(request.url,'https://interface.music.163.com/eapi/playlist/random/list/get');assert(request.body.includes('\"playlistId\":9007199254740993,'));assert(request.body.includes('\"songId\":9223372036854775806,'));assert.equal(body.alg,'');assert.equal(body.header,'{}');assert.equal(body.e_r,false);return {status:200,body:'{"code":200,"data":{"songIds":[{"id":42}]}}'};},()=>assert.fail('No interactive effect'));
assert.deepEqual(continuedLargeNative.result.order,['42']);assert(continuedLargeNative.effects.some(effect=>effect.type==='source.continue'));
// Server shuffle routes remain distinct from the official on-device fallback.
assert.equal(JSON.parse(shuffle.requests[0].body).header,'{}');assert.equal(JSON.parse(shuffle.requests[0].body).e_r,false);
assert.deepEqual(emptyShuffle.requests.map(request=>new URL(request.url).hostname),['interface.music.163.com','interface3.music.163.com','interfacetv.music.163.com']);assert.equal(JSON.parse(emptyShuffle.requests[1].body).e_r,'true');assert.equal(JSON.parse(emptyShuffle.requests[2].body).e_r,true);
const tvShuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:200,data:{songIds:[]}},{code:200,data:{songIds:[]}},{code:200,data:{songIds:[{id:43},{id:42}]}}]);assert.deepEqual(tvShuffle.result.result.order,['43','42']);
const expiredShuffle=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:301}]);assert.equal(expiredShuffle.result.error,'AUTH_EXPIRED');assert.equal(expiredShuffle.requests.length,1);
const boundaryShuffle=flow('cloudShuffle',{playlistId:'',songId:'42',collection:'LIKED_TRACKS'},request=>{const path=new URL(request.url).pathname,body=JSON.parse(request.body);if(path.endsWith('/nuser/account/get'))return {status:200,body:JSON.stringify(profile)};if(path.endsWith('/user/playlist'))return {status:200,body:JSON.stringify({code:200,playlist:[playlist(100+body.offset,body.offset===1?7:8,5)],more:body.offset<1})};assert.equal(body.header,'{}');assert.equal(body.e_r,new URL(request.url).hostname==='interface.music.163.com'?false:new URL(request.url).hostname==='interfacetv.music.163.com'?true:'true');return {status:200,body:JSON.stringify({code:200,data:{songIds:new URL(request.url).hostname==='interfacetv.music.163.com'?[{id:42}]:[]}})};},()=>assert.fail('No interactive effect'));
assert.deepEqual(boundaryShuffle.result.order,['42']);assert(boundaryShuffle.effects.some(effect=>effect.type==='source.continue'));
const inputPlaylist={...playlist(),trackCount:completeShuffleIds.length,trackIds:completeShuffleIds.map(id=>({id}))};
const fastShuffleInput=drive('feature.invoke',{feature:'discovery',action:'shuffleInput',parameters:{playlistId:'10'}},[{code:200,playlist:inputPlaylist}]);assert.deepEqual(fastShuffleInput.result.result.ids,completeShuffleIds);assert.equal(fastShuffleInput.result.result.executionTimeoutMs,2000);assert.equal(fastShuffleInput.requests.length,1);assert.equal(new URL(fastShuffleInput.requests[0].url).pathname,'/api/v6/playlist/detail');assert.equal(JSON.parse(fastShuffleInput.requests[0].body).n,1);
const likedShuffleInput=drive('feature.invoke',{feature:'discovery',action:'shuffleInput',parameters:{playlistId:'',collection:'LIKED_TRACKS'}},[profile,{code:200,playlist:[playlist(200,7,5)]},{code:200,playlist:{...playlist(200,7,5),trackIds:[{id:42},{id:43}]}}]);assert.deepEqual(likedShuffleInput.result.result.ids,['42','43']);assert.equal(likedShuffleInput.result.result.playlistId,'200');assert.equal(likedShuffleInput.requests.length,3);
const driftedShuffleInput=drive('feature.invoke',{feature:'discovery',action:'shuffleInput',parameters:{playlistId:'10'}},[{code:200,playlist:{...playlist(),trackCount:3,trackIds:[{id:42},{id:0},{id:43}]}}]);assert.deepEqual(driftedShuffleInput.result.result.ids,['42','43']);
const missingShuffleInput=drive('feature.invoke',{feature:'discovery',action:'shuffleInput',parameters:{playlistId:'10'}},[{code:200,playlist:{...playlist(),trackCount:3,trackIds:null}}]);assert.equal(missingShuffleInput.result.error,'INVALID_RESPONSE');
const corruptShuffleInput=drive('feature.invoke',{feature:'discovery',action:'shuffleInput',parameters:{playlistId:'10'}},[{code:200,playlist:{...playlist(),trackCount:1,trackIds:[{id:'bad'}]}}]);assert.equal(corruptShuffleInput.result.error,'INVALID_RESPONSE');
const emptyShuffleInput=drive('feature.invoke',{feature:'discovery',action:'shuffleInput',parameters:{playlistId:'10'}},[{code:200,playlist:{...playlist(),trackCount:0,trackIds:null}}]);assert.deepEqual(emptyShuffleInput.result.result.ids,[]);
const driftedLiked=drive('library.likedTracks',{metadataOnly:true,metadataLimit:30},[playlistCollection([null,playlist(200,7,5)]),{code:200,playlist:{...playlist(200,7,5),trackCount:1773,trackIds:[{id:42},{id:null},{id:43}],tracks:[song(42),song(43)]}}],{...clone(signed),account:{userId:'7'},storage:{cookie:signed.config.cookie}});assert.equal(driftedLiked.result.error,undefined);assert.deepEqual(driftedLiked.result.result.trackIds,['42','43']);assert.equal(driftedLiked.result.result.trackCount,2);
const underCountedPlaylist=drive('playlist.get',{playlistId:'10',metadataLimit:30},[{code:200,playlist:{...playlist(),trackCount:1,trackIds:[{id:42},{id:43}],tracks:[song(42)]}}]);assert.equal(underCountedPlaylist.result.error,undefined);assert.equal(underCountedPlaylist.result.result.trackCount,2);assert.deepEqual(underCountedPlaylist.result.result.trackIds,['42','43']);
const resilientPlaylists=value('library.createdPlaylists',{limit:10},[profile,playlistCollection([null,{...playlist(),id:'bad'},playlist(10,7)])]);assert.deepEqual(resilientPlaylists.items.map(v=>v.playlist.playlistId),['10']);
const mixedPlaylistRows=playlistCollection([{...playlist(9),name:' '},{...playlist(),id:'bad'},playlist(10),playlist(11)]);
const firstValidList=value('library.createdPlaylists',{limit:1},[mixedPlaylistRows],verifiedContext);
assert.equal(firstValidList.items[0].playlist.playlistId,'10');
const lastValidList=value('library.createdPlaylists',{limit:1,cursor:firstValidList.nextCursor},[mixedPlaylistRows],verifiedContext);
assert.equal(lastValidList.items[0].playlist.playlistId,'11');
assert.equal(lastValidList.hasMore,false);
const resilientAlbums=value('library.savedAlbums',{limit:10},[profile,{code:200,data:[null,{id:0},{id:30,name:'Album',artists:[{id:3,name:'Artist'}],size:5,picUrl:'https://p1.music.126.net/a.jpg'}],count:1,hasMore:false}]);assert.deepEqual(resilientAlbums.items.map(v=>v.album.albumId),['30']);
const resilientArtists=value('library.followedArtists',{limit:10},[profile,{code:200,data:[null,{id:'bad'},{id:40,name:'Artist',picUrl:'https://p1.music.126.net/ar.jpg'}],count:1,hasMore:false}]);assert.deepEqual(resilientArtists.items.map(v=>v.artist.artistId),['40']);
const webSwitch=flow('webLogin',{},request=>{assert.equal(JSON.parse(request.body).header.os,'pc');return {status:200,body:JSON.stringify(profile)};},()=>({cookie:'MUSIC_U=web-switched; __csrf=webcsrf'}),{...clone(entropy),storage:{cookie:'MUSIC_U=old-mobile; MUSIC_A=old-anon',sessionType:'Mobile',musicA:'old-anon'}});assert.equal(webSwitch.result.id,'7');assert.equal(webSwitch.storage.sessionType,'Web');
assert.equal(webSwitch.effects[0].type,'web.auth');
assert.equal(webSwitch.effects[0].parameters.userAgentSuffix,undefined);
assert.equal(webSwitch.effects[0].parameters.clientAppVersion,undefined);

function assertOfficialAccountCookies(context,expected){
 const page=flow('openPage',{page:'SecurityCenter'},()=>assert.fail('The page opens through the Web effect'),effect=>{
  assert.equal(effect.type,'web.page');
  const headers=effect.parameters.cookieHeaders;
  assert.deepEqual(Object.keys(headers).sort(),['music.163.com','st.music.163.com']);
  for(const [host,header] of Object.entries(headers)){
   const fields=Object.fromEntries(header.split('; ').map(pair=>[pair.slice(0,pair.indexOf('=')),pair.slice(pair.indexOf('=')+1)]));
   const accountCookies=Object.fromEntries(['MUSIC_U','MUSIC_A','__csrf'].filter(key=>key in fields).map(key=>[key,fields[key]]));
   assert.deepEqual(accountCookies,expected,host);
  }
  return {closed:true};
 },context);
 assert.equal(page.result.status,'closed');
 return page.storage;
}
const mobileAccount={...clone(anonymous),storage:password.storage};
const mobileCookies={MUSIC_U:'new-session',MUSIC_A:'mobile-anon',__csrf:'mobile-csrf'};
const otherProfile={code:200,account:{id:8},profile:{userId:8,vipType:0,nickname:'Second fixture'}};
const switchingAccount={...mobileAccount,storage:{...password.storage,phoneBindingFlow:'previous-account-flow'}};
for(const action of ['importCookie','webLogin','loginWithMobilePassword']){
 const mobile=action==='loginWithMobilePassword';
 // A verified UID change ends the old account even if the server returns the same MUSIC_U.
 for(const owner of ['account-b',mobileCookies.MUSIC_U])for(const suppliedAuxiliaries of [false,true]){
  const cookies=suppliedAuxiliaries?{MUSIC_U:owner,MUSIC_A:'new-anon',__csrf:'new-csrf'}:
   mobile?{MUSIC_U:owner,__csrf:'new-csrf'}:{MUSIC_U:owner};
  const cookie=Object.entries(cookies).map(([name,value])=>name+'='+value).join('; ');
  const parameters=mobile?{phone:'13800000000',password:'fixture'}:action==='importCookie'?{cookie}:{};
  const switched=flow(action,parameters,request=>{
   const reply={status:200,body:JSON.stringify(otherProfile)};
   if(!mobile){
    assert(!request.headers.Cookie.includes('mobile-anon'));
    assert(!request.headers.Cookie.includes('mobile-csrf'));
    return reply;
   }
   assert(new URL(request.url).pathname.endsWith('/login/cellphone'));
   return {...reply,setCookies:cookie.split('; ').map(field=>field+'; Path=/'),headers:{'X-Refresh-Token':'new-refresh'}};
  },effect=>{
   if(mobile){assert.equal(effect.parameters.name,'netease.securityHeaders');return security;}
   assert.equal(action,'webLogin');assert.equal(effect.type,'web.auth');return {cookie};
  },switchingAccount);
  assert.equal(switched.result.id,'8');
  assert.equal(switched.storage.credentialAccountId,'8');
  assert.equal(switched.storage.sessionType,mobile?'Mobile':'Web');
  if(mobile)assert.equal(switched.storage.refreshToken,'new-refresh');
  assertOfficialAccountCookies({...mobileAccount,storage:switched.storage},cookies);
  for(const previous of [mobileCookies.MUSIC_A,mobileCookies.__csrf,'mobile-refresh','previous-account-flow']){
   assert(!JSON.stringify(switched.storage).includes(previous),action+' retained a credential from the mobile account');
  }
  if(owner!==mobileCookies.MUSIC_U)assert(!JSON.stringify(switched.storage).includes(mobileCookies.MUSIC_U));
 }
}
for(const action of ['importCookie','webLogin']){
 const cookie='MUSIC_U='+mobileCookies.MUSIC_U;
 const renewed=flow(action,action==='importCookie'?{cookie}:{},()=>({status:200,body:JSON.stringify(profile)}),()=>({cookie}),mobileAccount);
 assert.equal(renewed.result.id,password.result.id);
 assertOfficialAccountCookies({...mobileAccount,storage:renewed.storage},mobileCookies);
 assert.equal(renewed.storage.refreshToken,'mobile-refresh');
}
const qrParameters={feature:'login',action:'qrStatus',parameters:{key:'fixture-pending-qr'}};
const stillWaiting=drive('feature.invoke',qrParameters,[{code:801}],switchingAccount).result;
assert.equal(stillWaiting.result.authenticated,false);
assertOfficialAccountCookies({...mobileAccount,storage:stillWaiting.storage},mobileCookies);
for(const extraCookies of [[],['MUSIC_A=qr-anon; Path=/','__csrf=qr-csrf; Path=/']]){
 const issued=drive('feature.invoke',qrParameters,[{code:803,setCookies:['MUSIC_U=new-session; Path=/',...extraCookies]}],switchingAccount).result;
 assert.equal(issued.result.authenticated,true);
 const expected=extraCookies.length?{MUSIC_U:'new-session',MUSIC_A:'qr-anon',__csrf:'qr-csrf'}:{MUSIC_U:'new-session'};
 assertOfficialAccountCookies({...mobileAccount,storage:issued.storage},expected);
 assert.notEqual(issued.storage.refreshToken,'mobile-refresh');
 assert.equal(issued.storage.phoneBindingFlow,undefined);
}
// Release 0.1.21 could persist the current Web cookie alongside fields from an earlier mobile account.
const previousMobileFields={csrf:'mobile-csrf',musicA:'mobile-anon',refreshToken:'mobile-refresh'};
for(const [legacyFieldsInConfig,sessionType,cookie] of [
 [false,'Web','MUSIC_U=account-b'],
 [true,'Web','MUSIC_U=account-b'],
 [false,'Mobile','MUSIC_U=account-b; MUSIC_A=mobile-anon; __csrf=mobile-csrf']
]){
 const oldSession={
  ...clone(anonymous),
  config:legacyFieldsInConfig?{...previousMobileFields,cookie:password.storage.cookie,sessionType:'Mobile'}:{},
  storage:{...(legacyFieldsInConfig?{}:previousMobileFields),cookie,sessionType}
 };
 const reopened=assertOfficialAccountCookies(oldSession,{MUSIC_U:'account-b'});
 assert.equal(value('feature.invoke',{feature:'login',action:'exportSession'},[],{...oldSession,storage:reopened}).value,'account-b');
}
const legacyMobileDevice={...clone(anonymous),storage:{sessionType:'Mobile',cookie:'MUSIC_U=legacy-mobile; NMTID=registered-mobile-device'}};
const firstDeviceRequest=drive('account.get',{},[profile],legacyMobileDevice);
const reopenedDeviceRequest=drive('account.get',{},[profile],{...legacyMobileDevice,storage:firstDeviceRequest.result.storage});
for(const read of [firstDeviceRequest,reopenedDeviceRequest]){
 assert(read.requests[0].headers.Cookie.split('; ').includes('NMTID=registered-mobile-device'));
}
const rejectedImport=drive('feature.invoke',{feature:'login',action:'importCookie',parameters:{cookie:'MUSIC_U=unverified'}},[{code:301}],mobileAccount);
assert.equal(rejectedImport.result.error,'AUTH_EXPIRED');
const rejectedWeb=flow('webLogin',{},()=>({status:200,body:'{"code":301}'}),()=>({cookie:'MUSIC_U=unverified'}),mobileAccount);
assert.deepEqual(rejectedWeb.result,{status:'failed',code:'AUTH_EXPIRED'});
for(const storage of [rejectedImport.result.storage??mobileAccount.storage,rejectedWeb.storage]){
 assertOfficialAccountCookies({...mobileAccount,storage},mobileCookies);
 assert.equal(storage.refreshToken,'mobile-refresh');
}
const refreshedMobile=drive('account.get',{},[{...profile,setCookies:['__csrf=renewed-csrf; Path=/']}],mobileAccount);
assert.equal(refreshedMobile.result.storage.refreshToken,'mobile-refresh');
assertOfficialAccountCookies({...mobileAccount,storage:refreshedMobile.result.storage},{...mobileCookies,__csrf:'renewed-csrf'});
const sameVerifiedAccount=drive('account.get',{},[{...profile,setCookies:['MUSIC_U=renewed-session; Path=/']}],mobileAccount);
assert.equal(sameVerifiedAccount.result.storage.refreshToken,'mobile-refresh');
assertOfficialAccountCookies({...mobileAccount,storage:sameVerifiedAccount.result.storage},{...mobileCookies,MUSIC_U:'renewed-session'});
const rotated=drive('account.get',{},[{...otherProfile,setCookies:['__csrf=rotated-csrf; Path=/','MUSIC_U=rotated-session; Path=/']}],mobileAccount);
assertOfficialAccountCookies({...mobileAccount,storage:rotated.result.storage},{MUSIC_U:'rotated-session',__csrf:'rotated-csrf'});
assert.notEqual(rotated.result.storage.refreshToken,'mobile-refresh');
// Full index and metadata are returned to the host without creating source snapshots.
const snapshotIds=completeShuffleIds.slice(0,1534),snapshotPlaylist={...playlist(),trackCount:snapshotIds.length,trackIds:snapshotIds.map(id=>({id}))};
const snapshotContext={...clone(signed),account:{userId:'7'},storage:{cookie:signed.config.cookie,'pending:fixture':'keep-pending'}};
const visibleSnapshot=drive('playlist.get',{playlistId:'10',metadataLimit:5000},[{code:200,playlist:{...snapshotPlaylist,tracks:snapshotIds.slice(0,1000).map(song)}}],snapshotContext);
assert.deepEqual(visibleSnapshot.result.result.trackIds,snapshotIds);assert.equal(visibleSnapshot.result.result.tracks.length,1000);assert.equal(visibleSnapshot.requests.length,1);assert.equal(visibleSnapshot.result.storage.playlistShuffleSnapshot,undefined);
const withSnapshot={...clone(snapshotContext),storage:clone(visibleSnapshot.result.storage)};
const fetchedInput=drive('feature.invoke',{feature:'discovery',action:'shuffleInput',parameters:{playlistId:'10'}},[{code:200,playlist:snapshotPlaylist}],withSnapshot);assert.deepEqual(fetchedInput.result.result.ids,snapshotIds);assert.equal(fetchedInput.requests.length,1);assert.equal(fetchedInput.result.storage.playlistShuffleSnapshot,undefined);
const likedMetadata=drive('library.likedTracks',{metadataOnly:true,metadataLimit:5000},[playlistCollection([playlist(200,7,5)]),{code:200,playlist:{...snapshotPlaylist,id:200,specialType:5,tracks:snapshotIds.slice(0,1000).map(song)}}],snapshotContext);assert.equal(likedMetadata.result.error,undefined);assert.equal(likedMetadata.requests.length,2);assert.equal(likedMetadata.result.result.playlistId,'200');assert.deepEqual(likedMetadata.result.result.trackIds,snapshotIds);assert.equal(likedMetadata.result.result.tracks.length,1000);assert.equal(likedMetadata.result.result.items,undefined);
const snapshotCloud=drive('feature.invoke',{feature:'discovery',action:'cloudShuffle',parameters:{playlistId:'10',songId:'42'}},[{code:200,data:{songIds:completeShuffleIds.map(id=>({id})),songData:completeShuffleIds.slice(0,30).map(id=>song(id))}}],withSnapshot);assert.deepEqual(snapshotCloud.result.result.order,completeShuffleIds);assert(Buffer.byteLength(JSON.stringify(snapshotCloud.result))<256*1024);assert.equal(snapshotCloud.result.storage.cookie,signed.config.cookie);
// Policy requests only fetch official experiment configuration; all ordering stays native.
const abReply=(name,group,clientConfig={})=>({status:200,body:JSON.stringify({code:200,data:[{abtestname:name,abtestgroup:group,clientConfig}]})});
const policy=flow('shufflePolicy',{},request=>{assert.equal(request.url,'https://interface3.music.163.com/eapi/experiment/group/batch/get');const name=JSON.parse(request.body).codeNames;assert.equal(JSON.parse(request.body).header,'{}');return name==='RandomPlaylist_Adjustment_Android'?abReply(name,'t3',{a0:'0.3',b0:1}):abReply(name,'t2',{a6:7});},()=>assert.fail('No host effect'),snapshotContext);
assert.equal(policy.requests.length,2);assert.equal(policy.effects.length,0);assert.deepEqual(policy.result,{parent:{code:200,data:{RandomPlaylist_Adjustment_Android:{expGroupName:'t3',clientConfig:{a0:'0.3',b0:1}}}},child:{code:200,data:{RandomPlaylist_Adjustment_T3_Android:{expGroupName:'t2',clientConfig:{a6:7}}}}});assert.equal(policy.storage.officialShuffleState,undefined);
const policyAgain=flow('shufflePolicy',{},request=>abReply(JSON.parse(request.body).codeNames,'c'),()=>assert.fail('No host effect'),{...snapshotContext,storage:policy.storage});assert.equal(policyAgain.requests.length,1);assert.equal(policyAgain.result.child,null);
assert.deepEqual(flow('shufflePolicy',{},()=>({status:0,body:''}),()=>assert.fail('No host effect'),snapshotContext).result,{parent:null,child:null});
assert.equal(drive('feature.invoke',{feature:'discovery',action:'shufflePolicy'},[{code:301}],snapshotContext).result.error,'AUTH_EXPIRED');
assert.equal(drive('feature.invoke',{feature:'discovery',action:'officialShuffle',parameters:{ids:['42'],playingId:'42'}},[],snapshotContext).result.error,'UNSUPPORTED');
const imported=flow('importCookie',{cookie:'MUSIC_U=imported-session'},()=>({status:200,body:JSON.stringify(profile)}),()=>assert.fail('Cookie import has no interactive effect'),entropy);assert.equal(imported.result.id,'7');assert.equal(imported.storage.cookie,'MUSIC_U=imported-session');
for(const [contentType,prefix]of [['track','R_SO_4_'],['playlist','A_PL_0_'],['album','R_AL_3_'],['program','A_DJ_1_']]){const comments=drive('feature.invoke',{feature:'social',action:'comments',parameters:{contentId:'42',contentType,sortType:'recommended'}},[{code:200,data:{comments:[]}}],anonymous);assert.equal(JSON.parse(comments.requests[0].body).threadId,prefix+'42');assert.equal(JSON.parse(comments.requests[0].body).sortType,99);}
for(const [sortType,cursor,expected]of [['hot','normalHot#78','normalHot#78'],['time','opaque-server-cursor','opaque-server-cursor'],['recommended','1758493972274','1758493972274'],['hot','','normalHot#40'],['time','','0'],['recommended','','40']]){const comments=drive('feature.invoke',{feature:'social',action:'comments',parameters:{contentId:'42',contentType:'track',pageNo:3,pageSize:20,sortType,cursor}},[{code:200,data:{comments:[]}}],anonymous);assert.equal(JSON.parse(comments.requests[0].body).cursor,expected);}
const commentArtworkKeys=['avatarUrl','backgroundUrl','coverUrl','picUrl','artworkUrl','avatarBadgeUrl','imageUrl'];
const commentUser={userId:7,nickname:'Fixture user',avatarUrl:'http://p1.music.126.net/avatar.jpg?param=36y36'};
const commentFixture={
 commentId:9,user:commentUser,content:'http://example.com/comment-link',
 beReplied:[{user:{...commentUser,userId:8}}],
 images:Object.fromEntries(commentArtworkKeys.map(key=>[key,'http://p2.music.126.net/'+key+'.jpg'])),
 emptyImages:{avatarUrl:'',coverUrl:null},
 secureImages:{avatarUrl:'https://p3.music.126.net/avatar.jpg?param=36y36'},
};
for(const action of ['comments','floorComments']){
 const projected=value('feature.invoke',{
  feature:'social',action,parameters:{contentId:'42',contentType:'track',parentCommentId:'9'},
 },[{code:200,data:{comments:[commentFixture]}}],anonymous).data.comments[0];
 assert.equal(projected.user.avatarUrl,'https://p1.music.126.net/avatar.jpg?param=36y36');
 assert.equal(projected.beReplied[0].user.avatarUrl,projected.user.avatarUrl);
 for(const key of commentArtworkKeys)assert.equal(projected.images[key],'https://p1.music.126.net/'+key+'.jpg');
 assert.deepEqual(projected.emptyImages,commentFixture.emptyImages);
 assert.deepEqual(projected.secureImages,{avatarUrl:'https://p1.music.126.net/avatar.jpg?param=36y36'});
 assert.equal(projected.content,commentFixture.content);
 assert.equal(projected.commentId,'9');
 assert.equal(projected.user.userId,'7');
}
const intelligence=drive('feature.invoke',{feature:'discovery',action:'intelligence',parameters:{id:'42',playlistId:'10',startSongId:'42'}},[{code:200,data:[{songInfo:song()}]}]);
assert.equal(intelligence.result.error,undefined);
assert.equal(intelligence.result.result.tracks[0].trackId,'42');
assert.equal(intelligence.requests[0].sdkConfig.mode,'api');
assert.equal(new URL(intelligence.requests[0].url).pathname,'/api/playmode/intelligence/list');
assert.deepEqual(JSON.parse(intelligence.requests[0].body),{songId:'42',type:'fromPlayOne',playlistId:'10',startMusicId:'42',count:1});
const searchSuggestions=value('feature.invoke',{feature:'discovery',action:'searchSuggestions',parameters:{query:'Fixture'}},[{code:200,result:{songs:[{id:42,name:'Song'}],artists:[{id:8,name:'Artist'}]}}],anonymous);assert.deepEqual(searchSuggestions.items.map(value=>value.type),['track','artist']);
const podcastSearch=value('feature.invoke',{feature:'podcasts',action:'search',parameters:{query:'Fixture',limit:1}},[{code:200,result:{djRadios:[{id:4,name:'Podcast'}],djRadiosCount:2}}],anonymous);assert.equal(podcastSearch.podcasts[0].id,'4');assert.equal(podcastSearch.hasMore,true);
assert.equal(value('feature.invoke',{feature:'discovery',action:'searchCategories'},[],anonymous).length,20);
// Advanced DTO projection keeps raw paging and the established report units.
const episodes=value('feature.invoke',{feature:'podcasts',action:'podcastPrograms',parameters:{radioId:'4',offset:10,limit:2}},[{code:200,count:20,more:true,programs:[{id:30,name:'Episode',duration:180000,radio:{id:4,name:'Podcast'},mainSong:{id:42}},{id:0,name:'Malformed episode'}]}],anonymous);assert.equal(episodes.programs.length,1);assert.equal(episodes.fetchedCount,2);assert.equal(episodes.totalCount,20);assert.equal(episodes.programs[0].mainSongId,'42');
const report=value('feature.invoke',{feature:'stats',action:'listeningStatsReport',parameters:{period:'Week'}},[{code:200,data:{startTime:1700000000000,endTime:1700600000000,listenTimeDistributionBlock:{playDuration:120,listenDays:2,durationDetails:[{period:'2026-11-06',duration:5,podcastDuration:2,audiobookDuration:1}],sections:[{type:'maxPlayRcmdChannel',value:20}]}}}]);assert.equal(report.totalMinutes,120);assert.equal(report.bins[0].durationMinutes,8);assert.equal(report.sections[0].type,'RecommendedSongsPercent');
const history=drive('feature.invoke',{feature:'history',action:'recordPlaybackStart',parameters:{songId:'42',startedAtMs:1700000000000,source:'foreign-source',sourceId:'42'}},[{code:200}]);const startLog=JSON.parse(JSON.parse(history.requests[0].body).logs)[0];assert.equal(startLog.action,'startplay');assert.equal(startLog.json.startlogtime,1700000000);assert.equal(startLog.json.logtime,1700000000000);assert.equal(startLog.json.source,'track');assert.equal(startLog.json.time,undefined);
const wikiBody={code:200,data:{blocks:[{code:'SONG_PLAY_ABOUT_SIMILAR_SONG',creatives:[{resources:[{resourceType:'song',resourceId:'43',uiElement:{mainTitle:{title:'Similar song'},subTitle:{title:'Artist'}}}]}]}]}};
const wikiParams={feature:'social',action:'songWiki',parameters:{songId:'42'}};
const wiki=drive('feature.invoke',wikiParams,[wikiBody,{code:200,songs:[{...alternateOrigin,id:43}]}],anonymous);
assert.equal(new URL(wiki.requests[1].url).pathname,'/api/v3/song/detail');
assert.deepEqual(JSON.parse(JSON.parse(wiki.requests[1].body).c),[{id:'43'}]);
assert.deepEqual(wiki.result.result.similarSongs,[{id:'43',title:'Similar song',artist:'Artist',note:null,artworkUrl:null,hasAlternateVersion:true}]);
assert.equal(value('feature.invoke',wikiParams,[wikiBody,{code:200,songs:[{...alternateOrigin,id:43}],privileges:[{id:43,cs:true}]}],anonymous).similarSongs[0].hasAlternateVersion,undefined);
assert.equal(value('feature.invoke',wikiParams,[wikiBody,{code:500}],anonymous).similarSongs[0].id,'43');
// Mobile telemetry keeps protocol and HTTP in the source; the SDK only encodes bytes.
const mobileClient={appver:'9.6.43',versioncode:'9006043',buildver:'261210174633',channel:'netease'};
const mobileUserAgentPrefix=`NeteaseMusic/${mobileClient.appver}.${mobileClient.buildver}(${mobileClient.versioncode});`;
function assertMobileClientCookies(header){
 for(const [key,value] of Object.entries(mobileClient))assert(header.split('; ').includes(`${key}=${value}`));
}
const oldLoginNonce='f'.repeat(32)+'_9007199254740991';
const oldMobileActions=['requestMobileSmsCode','loginWithMobileSms','loginWithMobilePassword','loginWithUpSms'];
const oldSmsCode='010101',oldSmsPhone='2025550100',oldSmsCountryCode='1',oldSmsUsername=oldSmsCountryCode+'-'+oldSmsPhone;
const oldMobilePlans=Object.fromEntries(oldMobileActions.map(action=>[
 `pending:login:${action}:${oldLoginNonce}`,
 JSON.stringify({
  params:{feature:'login',action,parameters:{phone:oldSmsPhone,countryCode:oldSmsCountryCode,...(action==='loginWithMobileSms'?{code:oldSmsCode}:{})}},
  ...(action==='loginWithMobileSms'?{
   featureBound:true,account:{phone:oldSmsPhone,countryCode:oldSmsCountryCode,username:oldSmsUsername},puzzleAttempts:0,
   ursPhase:'verify',step:'urs',ursHost:'sdk.reg.163.com',ursPath:'/uns/sdk/login/mob/sms/v1/login',
   ursParameters:{username:oldSmsUsername,smsCode:oldSmsCode},ursBody:{},segmentRequests:1,phase:'mobileSecurity',
  }:{}),nonce:oldLoginNonce,expiresAt:Date.now()+300000,
 }),
]));
const retainedPlans={
 [`pending:login:webLogin:${oldLoginNonce}`]:'web-login-plan',
 [`pending:login:loginWithMobileSmsOther:${oldLoginNonce}`]:'unrelated-plan',
 [`pending:security:beginPhoneBinding:${oldLoginNonce}`]:'phone-binding-plan',
 pendingPhoneReuse:'phone-reuse-challenge',
};
const oldLoginStorage=Object.freeze({...oldMobilePlans,...retainedPlans,cookie:'MUSIC_U=fixture-session',credentialOwner:'fixture-session',credentialAccountId:'7',sessionType:'Mobile'});
const readOnlySession=clone(plugin['feature.invoke']({feature:'login',action:'sessionState',parameters:{}},{...signed,storage:oldLoginStorage,readOnlyStorage:true}));
assert.deepEqual(readOnlySession,{result:{authenticated:true,kind:'mobile'}});
const migratedLoginStorage=drive('account.get',{},[profile],{...signed,storage:oldLoginStorage}).result.storage;
for(const key of Object.keys(oldMobilePlans))assert.equal(migratedLoginStorage[key],undefined);
for(const [key,value] of Object.entries(retainedPlans))assert.equal(migratedLoginStorage[key],value);
assert.equal(migratedLoginStorage.cookie,oldLoginStorage.cookie);
assert.equal(migratedLoginStorage.sessionType,oldLoginStorage.sessionType);
const incomingSmsParameters={phone:'2025550100',countryCode:'1',code:'123456'};
const incomingSmsContext={
 ...clone(entropy),
 storage:{cookie:'MUSIC_U=previous-session',sessionType:'Mobile',ursAppId:'sms-app',ursInstallationId:'sms-installation'},
};
let incomingSmsFinal,incomingSmsPendingContext,incomingSmsSecurity,incomingSmsDevice;
const incomingSms=flow('loginWithMobileSms',incomingSmsParameters,request=>{
 const path=new URL(request.url).pathname;
 const body=JSON.parse(request.body);
 if(path==='/uns/sdk/login/mob/sms/v1/login'){
  assert.equal(request.sdk,'netease.urs');
  assert.equal(body.parameters.username,'1-2025550100');
  assert.equal(body.parameters.smsCode,incomingSmsParameters.code);
  assert.equal(body.parameters.appId,'sms-app');
  return {status:200,body:'{"code":200,"data":{"token":"incoming-sms-proof"}}'};
 }
 if(path==='/eapi/middle/device-info/get'){
  assert.equal(body.ydDeviceToken,security.ydDeviceToken);
  return {status:200,body:'{"code":200,"data":{"sDeviceId":"sms-registered-device"}}'};
 }
 assert.equal(path,'/eapi/login/cellphone');
 assert.equal(request.sdkConfig.mode,'eapi');
 assert.equal(body.ursToken,'incoming-sms-proof');
 assert.equal(body.checkToken,security.checkToken);
 assert.equal(body.smsCode,undefined);
 assert.equal(request.headers['x-sDeviceId'],'sms-registered-device');
 assert.equal(request.headers['x-channel'],mobileClient.channel);
 assert(request.headers['User-Agent'].startsWith(mobileUserAgentPrefix));
 assertMobileClientCookies(request.headers.Cookie);
 assert(!request.headers.Cookie.includes('MUSIC_U='));
 return {status:200,body:JSON.stringify(profile),setCookies:['MUSIC_U=incoming-sms-session; Path=/']};
},effect=>{
 assert.equal(effect.type,'sdk.call');
 assert.equal(effect.parameters.name,'netease.securityHeaders');
 return {...security,sDeviceId:''};
},incomingSmsContext,(frame,context)=>{
 if(frame.result?.hostEffect?.parameters?.name==='netease.securityHeaders'){
  incomingSmsSecurity=clone(frame);
  assert.equal(frame.result.continuation.inline.ursLoginToken,'incoming-sms-proof');
  assert.equal(frame.result.continuation.key,undefined);
  assert(!Object.keys(frame.storage).some(key=>key.startsWith('pending:login:')));
  assert(!JSON.stringify(frame.storage).includes('incoming-sms-proof'));
  assert(!JSON.stringify(frame.storage).includes(incomingSmsParameters.code));
 }
 if(frame.state?.step==='mobileFinal'){
  incomingSmsFinal=clone(frame);
  incomingSmsPendingContext=clone(context);
 }
 if(frame.state?.step==='deviceRegistered')incomingSmsDevice=clone(frame);
});
assert.equal(incomingSms.requests.length,3);
assert.equal(incomingSms.effects.length,1);
assert.equal(incomingSms.result.authenticated,true);
assert.equal(incomingSms.storage.sessionType,'Mobile');
assert(incomingSms.storage.cookie.includes('MUSIC_U=incoming-sms-session'));
assert.equal(incomingSms.storage.ursLoginToken,undefined);
assert.equal(incomingSmsFinal.state.ursLoginToken,undefined);
assert.equal(incomingSmsFinal.request.headers.Cookie.match(/(?:^|; )EVNSM=([^;]+)/)?.[1],'1.0.0');
const failedDeviceRegistration=clone(plugin.onResponse('feature.invoke',{
 status:200,body:'{"code":200,"data":{}}',
},incomingSmsDevice.state,incomingSmsPendingContext));
assert.deepEqual(failedDeviceRegistration,{error:'INVALID_RESPONSE'});
for(const effect of [{ok:false,code:'CANCELLED'},{ok:true,result:{}}]){
 const cancelledOrMissingProof=clone(plugin['feature.invoke']({
  feature:'login',action:'loginWithMobileSms',parameters:{...incomingSmsParameters,$continuation:{
   state:incomingSmsSecurity.result.continuation,effect,token:'host-bound-token',
  }},
 },{...incomingSmsContext,storage:incomingSmsSecurity.storage}));
 assert.equal(cancelledOrMissingProof.request,undefined);
 if(effect.ok)assert.equal(cancelledOrMissingProof.error,'UNAVAILABLE');
 else{
  assert.deepEqual(cancelledOrMissingProof.result,{status:'cancelled',code:'CANCELLED'});
  assert.equal(cancelledOrMissingProof.storage.cookie,'MUSIC_U=previous-session');
  assert(!JSON.stringify(cancelledOrMissingProof.storage).includes('incoming-sms-proof'));
 }
}
const deniedIncomingSms=clone(plugin.onResponse('feature.invoke',{
 status:200,body:'{"code":500}',setCookies:['MUSIC_U=denied-session; Path=/'],
},incomingSmsFinal.state,incomingSmsPendingContext));
assert.equal(deniedIncomingSms.error,'UNAVAILABLE');
assert.deepEqual(deniedIncomingSms.diagnostic,{reason:'api-error',apiCode:500});
assert.equal(deniedIncomingSms.storage,undefined);
assert.equal(incomingSmsPendingContext.storage.cookie,'MUSIC_U=previous-session');
const mobileVerificationMessage='网易云音乐要求安全验证，请先在网易云音乐客户端完成验证，再重新登录。';
const verificationResponse={status:200,body:'{"code":8821}',setCookies:['MUSIC_U=unverified-session; Path=/']};
const loginVerificationRequired=clone(plugin.onResponse('feature.invoke',verificationResponse,incomingSmsFinal.state,incomingSmsPendingContext));
assert.deepEqual(loginVerificationRequired,{
 result:{status:'rejected',message:mobileVerificationMessage,captchaRequired:true},
 diagnostic:{reason:'api-error',apiCode:8821},
});
assert.equal(outgoingSmsFinal.state.params.action,'requestMobileSmsCode');
assert.deepEqual(clone(plugin.onResponse('feature.invoke',verificationResponse,outgoingSmsFinal.state,outgoingSmsContext)),loginVerificationRequired);
const passwordVerification=flow('loginWithMobilePassword',{phone:'2025550100',countryCode:'1',password:'password'},request=>{
 assert.equal(new URL(request.url).pathname,'/eapi/login/cellphone');
 return verificationResponse;
},effect=>{
 assert.equal(effect.parameters.name,'netease.securityHeaders');
 return security;
},incomingSmsContext);
assert.deepEqual(passwordVerification.result,loginVerificationRequired.result);
assert.equal(passwordVerification.requests.length,1);
assert.equal(passwordVerification.effects.length,1);
assert.equal(passwordVerification.storage.cookie,'MUSIC_U=previous-session');

const mobileHistoryContext={...clone(entropy),config:{...signed.config,deviceId:'snapshot-device',sDeviceId:'snapshot-safe-device',ursAppId:'history-app'},device:{osVersion:'17',model:'Fixture Model',brand:'Fixture',processName:'app.fixture',pid:123,buildId:'BUILD'}};
const historyParameters={songId:'42',source:'list',sourceId:'10',startedAtMs:1700000000000,title:'Fixture song',artist:'Fixture artist',durationMs:180000};
const historyStart=flow('recordPlaybackStart',historyParameters,request=>{
 if(new URL(request.url).host!=='clientlogsf.music.163.com')return {status:0,body:'',error:'NETWORK'};
 assert.equal(request.errorResponse,true);assert.equal(request.bodyEncoding,'base64');
 const bytes=Buffer.from(request.body,'base64'),serialized=bytes.toString('latin1'),filename=serialized.match(/filename="([^"]+)"/)[1];
 assert(serialized.includes('\x00\x01\x02'));
 assert.equal(request.headers['X-DeviceId'],'snapshot-device');
 assert.equal(request.headers['X-Appver'],mobileClient.appver);
 assert.equal(request.headers['X-Buildver'],mobileClient.buildver);
 assert.equal(request.headers['User-Agent'],`${mobileUserAgentPrefix}Dalvik/2.1.0 (Linux; U; Android 17; Fixture Model Build/BUILD)`);
 assertMobileClientCookies(request.headers.Cookie);
 return {status:200,body:JSON.stringify({code:200,data:{successfiles:[filename]}})};
},effect=>{
 assert.equal(effect.parameters.name,'netease.history');
 const args=effect.parameters.arguments,record=Buffer.from(args.recordBase64,'base64').toString('utf8').split('\u0001');
 assert.equal(args.meta.MUSIC_U,'fixture-session');
 assert.equal(args.meta.appver,mobileClient.appver);
 assert.equal(args.meta.buildver,mobileClient.buildver);
 assert.equal(record[1],'_plv');
 const data=JSON.parse(record[2]);
 assert.equal(data.id,42);assert.equal(data.startlogtime,1700000000);assert.equal(data.pid,123);assert.equal(data.songName,'Fixture song');
 return {bodyBase64:'AAEC'};
},mobileHistoryContext);assert.equal(historyStart.result.httpAccepted,false);assert.equal(historyStart.result.ncbl.fileAccepted,true);
const historyEnd=flow('recordPlaybackDuration',{...historyParameters,endedAtMs:1700000060500,playedDurationMs:60500,timeSeconds:60,endReason:'trackdone'},request=>{if(new URL(request.url).host==='clientlogsf.music.163.com'){assert.equal(request.headers['X-DeviceId'],'snapshot-device');return {status:0,body:'',error:'NETWORK'};}return {status:200,body:'{"code":200}'};},effect=>{const record=Buffer.from(effect.parameters.arguments.recordBase64,'base64').toString('utf8').split('\u0001');assert.equal(record[1],'_pld');assert.equal(JSON.parse(record[2]).time,60);return {bodyBase64:'AAEC'};},{...clone(mobileHistoryContext),config:{...mobileHistoryContext.config,deviceId:'later-device'},storage:historyStart.storage});assert.equal(historyEnd.result.httpAccepted,true);assert.equal(historyEnd.result.ncbl.fileAccepted,false);assert.equal(JSON.parse(historyEnd.storage.ncblSessions).length,0);assert.equal(historyEnd.storage.ncblEnding,undefined);
const failedCodec=flow('recordPlaybackStart',historyParameters,request=>{assert(new URL(request.url).pathname.endsWith('/feedback/weblog'));return {status:200,body:'{"code":200}'};},()=>({ok:false,code:'UNAVAILABLE'}),mobileHistoryContext);assert.equal(failedCodec.result.httpAccepted,true);assert.equal(failedCodec.result.ncbl.fileAccepted,false);
// Sparse libraries and late liked-list discovery resume without leaking partial pages.
function continuedCore(operation,parameters,respond,initial=entropy,effect=()=>assert.fail('Unexpected core effect')){let context=clone(initial),result=clone(plugin[operation](clone(parameters),context)),requests=[],segments=0,hops=0;for(let i=0;i<40;i++){assert.equal(result.error,undefined);if(result.request){assert(hops++<4);requests.push(result.request);result=clone(plugin.onResponse(operation,{status:200,body:JSON.stringify(respond(result.request,requests.length-1))},clone(result.state),context));continue;}context.storage=clone(result.storage||context.storage);if(result.result?.hostEffect){const reply=result.result.hostEffect.type==='source.continue'?null:effect(result.result.hostEffect);segments++;result=clone(plugin[operation]({...clone(parameters),$continuation:{state:result.result.continuation,effect:{ok:true,result:reply},token:'host-bound-token'}},context));hops=0;continue;}return {result:result.result,storage:context.storage,requests,segments};}assert.fail('Unbounded core continuation');}
// Immutable reads can overlap stateful calls without durable cookies or pending-plan writes.
const readOnlyContext={...clone(entropy),readOnlyStorage:true,account:{userId:'7'},storage:{cookie:'MUSIC_U=fixture-session',privateState:'retained'}};
const readOnlyBefore=clone(readOnlyContext.storage);
const readOnlyTrack=drive('catalog.track',{trackId:'42'},[{code:200,songs:[song()],setCookies:['MUSIC_U=temporary-response; Path=/']}],readOnlyContext);
assert.equal(readOnlyTrack.result.result.trackId,'42');assert.equal(readOnlyTrack.result.storage,undefined);assert.deepEqual(readOnlyContext.storage,readOnlyBefore);
const anotherReadOnlyTrack=drive('catalog.track',{trackId:'42'},[{code:200,songs:[song()]}],{...clone(readOnlyContext),secureRandomBase64:Buffer.alloc(256,5).toString('base64')});
const cookieField=(request,name)=>request.headers.Cookie.split('; ').find(value=>value.startsWith(name+'='));
for(const name of ['_ntes_nuid','NMTID','deviceId'])assert.equal(cookieField(readOnlyTrack.requests[0],name),cookieField(anotherReadOnlyTrack.requests[0],name));
const otherInstallation=drive('catalog.track',{trackId:'42'},[{code:200,songs:[song()]}],{...clone(readOnlyContext),device:{...readOnlyContext.device,installationId:'another-installation'}});
assert.notEqual(cookieField(readOnlyTrack.requests[0],'_ntes_nuid'),cookieField(otherInstallation.requests[0],'_ntes_nuid'));
const existingIdentity=JSON.stringify({nuid:'retained-installation',nmtid:'retained-track-id',csrf:'retained-csrf',wnmcid:'retained-wnmcid',ip:'116.25.1.2'});
const preservedIdentity=drive('catalog.track',{trackId:'42'},[{code:200,songs:[song()]}],{...clone(readOnlyContext),storage:{...readOnlyContext.storage,wireIdentity:existingIdentity}});
assert.equal(cookieField(preservedIdentity.requests[0],'_ntes_nuid'),'_ntes_nuid=retained-installation');assert.equal(preservedIdentity.result.storage,undefined);
for(const [feature,action,parameters,replies]of [
 ['cloud','cloudSongs',{offset:0,limit:30},[{code:200,data:[],count:0,size:0,maxSize:1}]],
 ['social','songWiki',{songId:'42'},[{code:200,data:{blocks:[]}}]],
 ['login','sessionState',{},[]],
]){const output=drive('feature.invoke',{feature,action,parameters},replies,readOnlyContext);assert.equal(output.result.error,undefined);assert.equal(output.result.storage,undefined);assert.deepEqual(readOnlyContext.storage,readOnlyBefore);}
let forceReadOnlyPodcastBoundary=true;
const readOnlyPodcast=flow('podcastHome',{},podcastHomeResponse,()=>assert.fail('Only internal continuation is allowed'),readOnlyContext,frame=>{
 if(frame.request&&forceReadOnlyPodcastBoundary){frame.state.segmentRequests=4;forceReadOnlyPodcastBoundary=false;}
 if(frame.result?.hostEffect){assert.equal(frame.storage,undefined);assert.equal(frame.result.continuation.key,undefined);assert(frame.result.continuation.inline);assert.equal(frame.result.continuation.inline.store,undefined);}
});
assert.deepEqual(readOnlyPodcast.result,podcastHome.result);assert.equal(readOnlyPodcast.effects.length,1);assert.deepEqual(readOnlyPodcast.storage,readOnlyBefore);
const readOnlySparse=continuedCore('library.savedPlaylists',{limit:1},request=>{const path=new URL(request.url).pathname,payload=JSON.parse(request.body);assert(path.endsWith('/user/playlist/collect'));return Number(payload.offset)<4?playlistCollection([null],true):playlistCollection([playlist(999,8)]);},readOnlyContext);
assert.equal(readOnlySparse.result.items[0].playlist.playlistId,'999');assert.equal(readOnlySparse.segments,1);assert.deepEqual(readOnlySparse.storage,readOnlyBefore);
const purePodcastStart=clone(plugin['feature.invoke']({feature:'podcasts',action:'podcastHome',parameters:{}},clone(readOnlyContext)));purePodcastStart.state.segmentRequests=4;
const purePodcastPending=clone(plugin.onResponse('feature.invoke',podcastHomeResponse(purePodcastStart.request,purePodcastStart.state,0),purePodcastStart.state,clone(readOnlyContext)));
const purePodcastCancelled=clone(plugin['feature.invoke']({feature:'podcasts',action:'podcastHome',parameters:{$continuation:{state:purePodcastPending.result.continuation,effect:{ok:false,code:'CANCELLED'},token:'owned-inline-token'}}},clone(readOnlyContext)));
assert.deepEqual(purePodcastCancelled.result,{status:'cancelled',code:'CANCELLED'});assert.equal(purePodcastCancelled.storage,undefined);
const mismatchedInline=clone(purePodcastPending.result.continuation);mismatchedInline.inline.params.action='podcasts';
assert.equal(clone(plugin['feature.invoke']({feature:'podcasts',action:'podcastHome',parameters:{$continuation:{state:mismatchedInline,effect:{ok:true,result:null},token:'owned-inline-token'}}},clone(readOnlyContext))).error,'UNAVAILABLE');
const sparse=continuedCore('library.savedPlaylists',{limit:1},request=>{const path=new URL(request.url).pathname,payload=JSON.parse(request.body);if(path.endsWith('/nuser/account/get'))return profile;assert(path.endsWith('/user/playlist/collect'));return Number(payload.offset)<4?playlistCollection([null],true):playlistCollection([playlist(999,8)]);});assert.equal(sparse.result.items[0].playlist.playlistId,'999');assert.equal(sparse.segments,1);assert(!Object.keys(sparse.storage).some(key=>key.startsWith('pending:core:')));
const lateLiked=continuedCore('library.likedTracks',{limit:2},request=>{const path=new URL(request.url).pathname,payload=JSON.parse(request.body);if(path.endsWith('/nuser/account/get'))return profile;if(path.endsWith('/user/playlist/create'))return Number(payload.offset)<2?playlistCollection([playlist(1000+Number(payload.offset))],true):playlistCollection([playlist(10,7,5)]);if(path.endsWith('/playlist/detail'))return {code:200,playlist:playlist()};return {code:200,songs:[song()]};});assert.deepEqual(lateLiked.result.items.map(item=>item.track.trackId),['42','42']);assert.equal(lateLiked.segments,1);
assert.equal(drive('track.like',{trackId:'42',liked:true},[profile,{}]).result.error,'INVALID_RESPONSE');
assert.equal(drive('feature.invoke',{feature:'messages',action:'sendPrivateText',parameters:{userIds:['9'],message:'Hi'}},[{}]).result.error,'INVALID_RESPONSE');
// Public online reads stay available without a local account.
for(const [feature,action,parameters]of [['social','comments',{threadId:'R_SO_4_42'}],['social','floorComments',{threadId:'R_SO_4_42',parentCommentId:'9'}],['social','songWiki',{songId:'42'}],['account','accountDetail',{userId:'9'}],['account','accountPlaylists',{userId:'9'}],['account','accountConnections',{userId:'9'}],['stats','userPlayRecords',{userId:'9'}]]){const first=clone(plugin['feature.invoke']({feature,action,parameters},clone(anonymous)));assert.equal(first.error,undefined,action);assert(first.request,action);}
const accountLists=value('feature.invoke',{feature:'account',action:'accountPlaylists',parameters:{userId:'9',offset:100,limit:2000}},request=>{const payload=JSON.parse(request.body);assert.equal(payload.limit,100);assert.equal(payload.offset,100);return {code:200,playlist:Array.from({length:100},(_,i)=>playlist(1100+i,9)),more:true};},anonymous);assert.equal(accountLists.playlists.length,100);assert.equal(accountLists.nextOffset,200);assert.equal(accountLists.hasMore,true);
const connections=flow('accountConnections',{userId:'9',type:'Followers',pageSize:2},request=>{const path=new URL(request.url).pathname;if(path.includes('getfolloweds')){const payload=JSON.parse(request.body);assert.equal(payload.userId,'9');assert.equal(payload.time,'0');assert.equal(payload.getcounts,'true');return {status:200,body:JSON.stringify({code:200,followeds:[{userId:11,nickname:'Verified artist',authStatus:1},{userId:12,nickname:'Identity mismatch',authStatus:1}],more:true})};}return {status:200,body:JSON.stringify({code:200,profile:{userId:11,artistId:80}})};},()=>assert.fail('No external effect needed'),entropy);assert.equal(connections.result.users[0].artistId,'80');assert.equal(connections.result.users[1].artistId,null);assert.equal(connections.result.nextOffset,2);assert.equal(connections.result.hasMore,true);
assert.equal(value('feature.invoke',{feature:'social',action:'shareLink',parameters:{resource:{kind:'Song',id:'42'}}},[],anonymous),'https://music.163.com/song?id=42');
// Link recipes are source-owned, lossless, and cannot navigate another provider's host.
assert.deepEqual(value('links.resolve',{text:'Share https://music.163.com/#/song?id=9223372036854775806'},[],anonymous),{contentRef:{providerId:'netease',type:'track',contentId:'9223372036854775806'}});
for(const host of ['music.163.com','y.music.163.com','st.music.163.com']){
 assert(manifest.linkHosts.includes(host));
 assert(hasNetworkGrant(host));
}
for(const [kind,type] of Object.entries({song:'track',playlist:'playlist',album:'album',artist:'artist'})){
 const url=`https://y.music.163.com/m/${kind}?id=3334010915&uct2=abc%2F%3D%3D&fx-wechatnew=t1`;
 assert.deepEqual(value('links.resolve',{url},[],anonymous),{contentRef:{providerId:'netease',type,contentId:'3334010915'}});
}
assert.equal(value('links.resolve',{url:'https://y.music.163.com.example.org/m/song?id=42'},[],anonymous),null);
assert.equal(value('links.resolve',{url:'https://music.163.com.evil.invalid/song?id=42'},[],anonymous),null);
assert.equal(value('links.resolve',{url:'https://music.163.com/song?id=42%2F..'},[],anonymous),null);
const invitation=value('links.resolve',{text:'Join https://st.music.163.com/listen-together/a?roomId=r1&amp;inviterUid=9&songId=42'},[],anonymous);assert.equal(invitation.featureRoute,'listen_together');assert.deepEqual(invitation.parameters.invitation,{roomId:'r1',inviterId:'9',songId:'42'});
const officialCookie='MUSIC_U=fixture-session; MUSIC_A=fixture-anon; __csrf=fixture-csrf; URS_APPID=raw-urs; deviceId=raw-device; sDeviceId=raw-safe-device; os=pc; appver=old; unrelated=private';
const officialLogin=flow('importCookie',{cookie:officialCookie},()=>({status:200,body:JSON.stringify(profile)}),()=>assert.fail('Cookie import has no external effect'),anonymous);
const officialPageContext={
 ...clone(entropy),
 config:{...entropy.config,ursAppId:'config-urs',deviceId:'config-device'},
 storage:{...officialLogin.storage,deviceId:'stored-device'}
};
for(const [page,url] of [
 ['PhoneBinding','https://music.163.com/st/platform/bind'],
 ['DeviceManagement','https://st.music.163.com/g/device?full_screen=true&keep_status_bar=true'],
 ['SecurityCenter','https://st.music.163.com/st/user-new/securitycenter/index.html']
]){
 const official=flow('openPage',{page},()=>assert.fail('Web effect owns network'),effect=>{
  assert.equal(effect.type,'web.page');
  const params=effect.parameters;
  assert.equal(params.url,url);
  assert.equal(params.bridgeAliases['nm.user.isLogin'],'session.present');
  assert.deepEqual(params.cookieNames,['MUSIC_U','MUSIC_A','__csrf']);
  assert.deepEqual(params.allowedHosts,['music.163.com','st.music.163.com']);
  assert.deepEqual(Object.keys(params.cookieHeaders),params.allowedHosts);
  const expectedCookie=`MUSIC_U=fixture-session; MUSIC_A=fixture-anon; URS_APPID=config-urs; __csrf=fixture-csrf; deviceId=stored-device; sDeviceId=raw-safe-device; os=android; appver=${mobileClient.appver}`;
  for(const host of params.allowedHosts)assert.equal(params.cookieHeaders[host],expectedCookie);
  assert.equal(params.userAgentSuffix,`CloudMusic/0.1.2 NeteaseMusic/${mobileClient.appver}`);
  assert.equal(params.clientAppVersion,mobileClient.appver);
  return {closed:true};
 },officialPageContext);
 assert.equal(official.result.status,'closed');
}
assert.equal(drive('feature.invoke',{feature:'web',action:'openPage',parameters:{page:'https://unapproved.invalid'}},[],entropy).result.error,'UNSUPPORTED');
// Device registration stays plugin-owned, and the final login uses the just-issued identity.
const deviceProof={...security,sDeviceId:undefined,androidId:'private-android',model:'Fixture device'};
const registered=flow('loginWithMobilePassword',{phone:'13800000000',password:'password'},request=>{const path=new URL(request.url).pathname;if(path.endsWith('/ini'))return {status:200,body:'{"code":200,"data":{"appId":"fixture-app-id"}}'};if(path.endsWith('/middle/device-info/get')){assert.equal(JSON.parse(request.body).androidId,'private-android');return {status:200,body:'{"code":200,"data":{"sDeviceId":"new-server-device","initAppBySDeviceId":true}}'};}assert.equal(request.headers['x-deviceId'],'new-server-device');assert.equal(request.headers['x-sDeviceId'],'new-server-device');assert(!request.headers.Cookie.includes('MUSIC_U='));assert(!request.headers.Cookie.includes('MUSIC_A='));assert.equal(JSON.parse(request.body).header,'{}');assert.equal(JSON.parse(request.sdkConfig.formFields).ydDeviceToken,'device-proof');return {status:200,body:JSON.stringify(profile),setCookies:['MUSIC_U=registered-session; Path=/']};},()=>deviceProof,entropy);assert.equal(registered.storage.deviceId,'new-server-device');assert.equal(registered.result.id,'7');
const summary=flow('summary',{},request=>{const path=new URL(request.url).pathname;if(path.endsWith('/nuser/account/get'))return {status:200,body:JSON.stringify(profile)};const body=path.endsWith('/cellphone')?{code:200,data:{bind:true,number:'138****0000'}}:path.endsWith('/status/get')?{code:200,data:true}:path.endsWith('/device/list')?{code:200,data:{userDeviceList:[{}]}}:{code:200,bindings:[{type:1,tokenJsonStr:'{"nickname":"Bound name"}'}]};return {status:200,body:JSON.stringify(body)};},()=>assert.fail('Summary continuation is internal'),entropy);assert.equal(summary.result.phone,'138****0000');assert.equal(summary.result.deviceCount,1);assert.equal(summary.result.bindings[0].displayName,'Bound name');assert.equal(summary.effects[0].type,'source.continue');
// Phone binding keeps eligibility, each SMS and explicit conflict confirmation in their server-defined order.
const oldPhone='12345678000',newPhone='12345678001',phoneCode='012345',countryCode='86';
const phoneStatus='/user/binding/cellphone',phoneSafecheck='/user/bindorunbind/safecheck';
const phoneReplace='/feedback/account/cellphone/replace',phoneSms='/middle/captcha/sent/v1';
const phoneCaptcha='fixture-captcha-proof';
const phoneSecurityCookies={nmcid:'fixture-nmcid',nmdi:'fixture-nmdi',nmtid:'fixture-nmtid'};
function phoneBindingCall(action,parameters,steps,storage={}){
 const output=flow(action,parameters,(request,state,index)=>{
  const [path,body,reply,setCookies]=steps[index];
  assert.equal(new URL(request.url).pathname,`/eapi${path}`);
  const {rnBundleName,rnBundleVersion,checkToken,header,e_r,...fields}=JSON.parse(request.body);
  assert.deepEqual(fields,body);
  assert.equal(rnBundleName,'find-account-back');
  assert.equal(rnBundleVersion,'0.0.2');
  assert.equal(checkToken,`guardian-proof-${index}`);
  assert.equal(request.headers['X-antiCheatToken'],checkToken);
  assert.equal(request.headers['x-appver'],mobileClient.appver);
  for(const [name,value] of Object.entries(phoneSecurityCookies))assert(request.headers.Cookie.includes(`${name.toUpperCase()}=${value}`));
  assert.equal(header,'{}');assert.equal(e_r,false);
  return {status:200,body:typeof reply==='string'?reply:JSON.stringify(reply),setCookies};
 },(effect,index)=>{
  assert.equal(effect.type,'sdk.call');
  const [,body]=steps[index],captcha=body.secureCaptcha===phoneCaptcha;
  assert.equal(effect.parameters.name,captcha?'netease.accountCaptcha':'netease.securityHeaders');
  assert.deepEqual(effect.parameters.arguments,{});
  return {checkToken:`guardian-proof-${index}`,ydDeviceToken:'fixture-yidun-device',securityCookies:phoneSecurityCookies,...(captcha?{validate:phoneCaptcha}:{})};
 },{...entropy,storage},frame=>{
  const saved=JSON.stringify(frame.storage||{});
  for(const privateValue of [oldPhone,newPhone,phoneCode,phoneCaptcha,'guardian-proof-',...Object.values(phoneSecurityCookies)])assert(!saved.includes(privateValue));
 });
 assert.equal(output.requests.length,steps.length);
 return output;
}
function phoneBindingInvoke(action,parameters,storage){
 return clone(plugin['feature.invoke']({feature:'security',action,parameters},{...entropy,storage}));
}
const phoneSafetyFields={yidunDeviceToken:'fixture-yidun-device',subBizType:'0',secureCaptcha:''};
const startedBinding=phoneBindingCall('beginPhoneBinding',{},[
 [phoneStatus,{},{code:200,data:{bind:false}}],
 [phoneSafecheck,{...phoneSafetyFields,bizType:'bind_cellphone'},{code:200}]
]);
assert.deepEqual(startedBinding.result,{flowId:startedBinding.result.flowId,stage:'new',bound:false,maskedNumber:null});
const phoneAttempt={flowId:startedBinding.result.flowId,phone:newPhone,countryCode};
assert.equal(phoneBindingInvoke('submitPhoneBindingCode',{...phoneAttempt,code:phoneCode},startedBinding.storage).error,'VERIFICATION_REQUIRED');
const expiredStorage={...startedBinding.storage,phoneBindingFlow:JSON.stringify({...JSON.parse(startedBinding.storage.phoneBindingFlow),expiresAt:0})};
const expiredFlow=phoneBindingInvoke('sendPhoneBindingCode',phoneAttempt,expiredStorage);
assert.deepEqual(expiredFlow.result,{stage:'expired',reason:'flowExpired'});
assert.equal(expiredFlow.storage.phoneBindingFlow,undefined);
assert.equal(expiredFlow.request,undefined);
const sentBinding=phoneBindingCall('sendPhoneBindingCode',phoneAttempt,[
 [phoneSms,{scene:'8',ctcode:countryCode,cellphone:newPhone},{code:200}]
],startedBinding.storage);
assert.deepEqual(sentBinding.result,{stage:'new',status:'sent',cooldownSeconds:60});
assert.equal(phoneBindingInvoke('confirmPhoneBinding',{...phoneAttempt,code:phoneCode},sentBinding.storage).error,'VERIFICATION_REQUIRED');
const bindFields={scene:'8',newTel:newPhone,countryCode,captcha:phoneCode};
// Abandoned or failed verification must not consume a durable continuation slot.
const pendingBindingContext={...entropy,storage:sentBinding.storage};
for(let retry=0;retry<17;retry++){
 const pending=phoneBindingInvoke('beginPhoneBinding',{},sentBinding.storage);
 assert.equal(pending.storage,undefined);
 assert.equal(pending.result.continuation.key,undefined);
 assert.equal(pending.result.continuation.inline.store,undefined);
}
const submitBinding='submitPhoneBindingCode',bindingInput={...phoneAttempt,code:phoneCode};
const pendingBinding=phoneBindingInvoke(submitBinding,bindingInput,sentBinding.storage);
const resumeBinding=(state,effect)=>phoneBindingInvoke(submitBinding,{
 ...bindingInput,$continuation:{state,effect,token:'host-bound-token'}
},sentBinding.storage);
const frame=pendingBinding.result.continuation;
assert.deepEqual(resumeBinding(frame,{ok:false,code:'CANCELLED'}),{result:{status:'cancelled',code:'CANCELLED'}});
assert.deepEqual(resumeBinding(frame,{ok:true,result:{}}),{error:'INVALID_RESPONSE'});
assert.deepEqual(resumeBinding({...frame,key:'mixed'},{ok:true,result:security}),{error:'INVALID_RESPONSE'});
assert.deepEqual(resumeBinding({...frame,inline:{...frame.inline,phoneBindingStep:'status'}},{ok:true,result:security}),{error:'INVALID_RESPONSE'});
const bindingRequest=resumeBinding(frame,{ok:true,result:security});
assert.equal(bindingRequest.request.errorResponse,true);
for(const [response,code,diagnostic] of [
 [{status:200,body:'{"code":500}',setCookies:['MUSIC_U=denied-replacement; Path=/']},'UNAVAILABLE',{reason:'api-error',apiCode:500}],
 [{status:200,body:'{"code":400,"message":null,"msg":{}}'},'UNAVAILABLE',{reason:'api-error',apiCode:400}],
 [{status:200,body:'{"code":401,"message":"Fixture session expired"}'},'AUTH_EXPIRED',{reason:'api-error',apiCode:401}],
 [{status:200,body:'{"code":200,"data":{"replaceResult":"false"}}'},'INVALID_RESPONSE',{reason:'unrecognized-phone-replace-result',apiCode:200}],
 [{status:0,error:'TIMEOUT'},'TIMEOUT'],
 [{status:0,error:'NETWORK'},'NETWORK']
]){
 const failed=clone(plugin.onResponse('feature.invoke',response,clone(bindingRequest.state),pendingBindingContext));
 assert.equal(failed.error,code);
 assert.deepEqual(failed.diagnostic,diagnostic);
 assert.equal(failed.storage,undefined);
}
for(const [body,message] of [
 [{code:400,message:'  Fixture\u202E rejection  ',msg:'Unused fixture'},'Fixture  rejection'],
 [{code:400,message:'\n',msg:'Fixture fallback'},'Fixture fallback'],
 [{code:400,msg:'x'.repeat(239)+'\u{1F600}'},'x'.repeat(239)]
]){
 const rejection=clone(plugin.onResponse('feature.invoke',{
  status:200,body:JSON.stringify(body),setCookies:['MUSIC_U=denied-replacement; Path=/']
 },clone(bindingRequest.state),pendingBindingContext));
 assert.deepEqual(rejection,{result:{stage:'rejected',message}});
}
const completedBinding=phoneBindingCall('submitPhoneBindingCode',{...phoneAttempt,code:phoneCode},[
 [phoneReplace,bindFields,{code:200,data:{phoneCheckResult:{exist:-1}}},['MUSIC_U=unexpected-replacement; Path=/']]
],sentBinding.storage);
assert.deepEqual(completedBinding.result,{stage:'complete'});
assert.equal(completedBinding.storage.phoneBindingFlow,undefined);
assert.equal(completedBinding.storage.cookie,sentBinding.storage.cookie);

const replaceSafetyFields={...phoneSafetyFields,bizType:'replace_cellphone'};
const startReplacement=phoneBindingCall('beginPhoneBinding',{},[
 [phoneStatus,{},{code:200,data:{bind:true,number:oldPhone}}],
 [phoneSafecheck,replaceSafetyFields,{code:8821}],
 [phoneSafecheck,{...replaceSafetyFields,secureCaptcha:phoneCaptcha},{code:8830}],
 [phoneReplace+'/check',{},{code:200}]
]);
const flowId=startReplacement.result.flowId;
assert.deepEqual(startReplacement.result,{flowId,stage:'old',bound:true,maskedNumber:'****8000'});
const oldChallenge={flowId,phone:oldPhone,countryCode},newChallenge={flowId,phone:newPhone,countryCode};
const sentOld=phoneBindingCall('sendPhoneBindingCode',oldChallenge,[
 [phoneSms,{scene:'2',ctcode:countryCode,cellphone:oldPhone,type:'1'},{code:200}]
],startReplacement.storage);
assert.equal(phoneBindingInvoke('submitPhoneBindingCode',{...newChallenge,code:phoneCode},sentOld.storage).error,'VERIFICATION_REQUIRED');
assert.equal(phoneBindingInvoke('submitPhoneBindingCode',{...oldChallenge,code:phoneCode},{...sentOld.storage,cookie:'MUSIC_U=different-account'}).error,'VERIFICATION_REQUIRED');
const verifiedOld=phoneBindingCall('submitPhoneBindingCode',{...oldChallenge,code:phoneCode},[
 [phoneReplace,{scene:'2',oldTel:oldPhone,oldcaptcha:phoneCode,oldCountryCode:countryCode},{code:200}]
],sentOld.storage);
assert.deepEqual(verifiedOld.result,{stage:'new'});
const sentNew=phoneBindingCall('sendPhoneBindingCode',newChallenge,[
 [phoneSms,{scene:'2',ctcode:countryCode,cellphone:newPhone},{code:200}]
],verifiedOld.storage);
const replaceFields={...bindFields,scene:'2'};
const replacementInput={...newChallenge,code:phoneCode};
const missingVerification={code:400,message:'验证信息为空'};
const firstTimeBindingRejection=phoneBindingCall(submitBinding,bindingInput,[
 [phoneReplace,bindFields,missingVerification]
],sentBinding.storage);
assert.deepEqual(firstTimeBindingRejection.result,{stage:'rejected',message:missingVerification.message});
const startedWithoutOld=phoneBindingCall('beginPhoneBinding',{},[
 [phoneStatus,{},{code:200,data:{bind:true}}],
 [phoneSafecheck,replaceSafetyFields,{code:200}],
 [phoneReplace+'/check',{},{code:200}]
]);
assert.equal(startedWithoutOld.result.stage,'new');
const recoveryInput={...replacementInput,flowId:startedWithoutOld.result.flowId};
const sentBeforeRecovery=phoneBindingCall('sendPhoneBindingCode',recoveryInput,[
 [phoneSms,{scene:'2',ctcode:countryCode,cellphone:newPhone},{code:200}]
],startedWithoutOld.storage);
const requiresOld=phoneBindingCall(submitBinding,recoveryInput,[
 [phoneReplace,replaceFields,missingVerification,['MUSIC_U=ignored-replacement; Path=/']]
],sentBeforeRecovery.storage);
assert.deepEqual(requiresOld.result,{stage:'old',reason:'missingVerification'});
assert.equal(requiresOld.storage.cookie,sentBeforeRecovery.storage.cookie);
const recoveryFlow=JSON.parse(requiresOld.storage.phoneBindingFlow);
assert.equal(recoveryFlow.id,recoveryInput.flowId);
assert.equal(recoveryFlow.phoneDigest,undefined);
assert.equal(phoneBindingInvoke(submitBinding,recoveryInput,requiresOld.storage).error,'VERIFICATION_REQUIRED');
const stillMissingVerification=phoneBindingCall(submitBinding,replacementInput,[
 [phoneReplace,replaceFields,missingVerification]
],sentNew.storage);
assert.deepEqual(stillMissingVerification.result,{stage:'rejected',message:missingVerification.message});
assert.equal(stillMissingVerification.storage.phoneBindingFlow,sentNew.storage.phoneBindingFlow);
for(const reply of [
 {code:200,data:{replaceResult:false,phoneCheckResult:{exist:0}}},
 '{"code":200,"data":{"replaceResult":false,"phoneCheckResult":{"exist":9007199254740993}}}',
 {code:200,data:{phoneCheckResult:{cellphone:'***8001',nickname:'Fixture account'}}}
]){
 const conflict=phoneBindingCall('submitPhoneBindingCode',replacementInput,[
  [phoneReplace,replaceFields,reply]
 ],sentNew.storage);
 assert.deepEqual(conflict.result,{stage:'confirm',reason:'phoneInUse'});
 assert.equal(conflict.storage.cookie,sentNew.storage.cookie);
 const confirmed=phoneBindingCall('confirmPhoneBinding',replacementInput,[
  [phoneReplace,{...replaceFields,confirm:'true'},{code:200,data:{replaceResult:true}}]
 ],conflict.storage);
 assert.deepEqual(confirmed.result,{stage:'complete'});
 assert.equal(confirmed.storage.phoneBindingFlow,undefined);
 assert.equal(confirmed.storage.cookie,sentNew.storage.cookie);
}
for(const data of [{replaceResult:1},{replaceResult:'true'},{phoneCheckResult:{exist:'-1'}}]){
 const completed=phoneBindingCall('submitPhoneBindingCode',replacementInput,[
  [phoneReplace,replaceFields,{code:200,data}]
 ],sentNew.storage);
 assert.deepEqual(completed.result,{stage:'complete'});
 assert.equal(completed.storage.phoneBindingFlow,undefined);
}
const limitedReplacement=phoneBindingCall('beginPhoneBinding',{},[
 [phoneStatus,{},{code:200,data:{bind:true}}],
 [phoneSafecheck,replaceSafetyFields,{code:200}],
 [phoneReplace+'/check',{},{code:8841}]
]);
assert.deepEqual(limitedReplacement.result,{stage:'blocked',reason:'recentLogin'});
assert.equal(limitedReplacement.storage.phoneBindingFlow,undefined);
// The source owns all request profiles; the SDK receives only encryption inputs.
const webContext={...clone(anonymous),config:{cookie:'MUSIC_U=web-token; __csrf=web-csrf',sessionType:'web'}};
const webWire=drive('playback.resolve',{trackId:'42',quality:'standard'},[publicAudio],webContext).requests[0];
assert.deepEqual(Object.keys(webWire.sdkConfig).sort(),['mode','signingPath']);assert.equal(webWire.sdkConfig.signingPath,'/api/song/enhance/player/url/v1');
assert.equal(JSON.parse(webWire.body).header.os,'pc');assert.equal(JSON.parse(webWire.body).header.MUSIC_U,'web-token');assert.equal(JSON.parse(webWire.body).e_r,false);assert(webWire.headers.Cookie.includes('os=pc'));assert(webWire.headers['User-Agent'].includes('NeteaseMusicDesktop/3.0.18.203152'));assert(!Object.keys(webWire.headers).some(key=>/^x-netease-/i.test(key)));
const mobileContext={...clone(signed),config:{...signed.config,cookie:'MUSIC_U=mobile-token; MUSIC_A=mobile-a; __csrf=mobile-csrf; appver=old; versioncode=old; buildver=old; channel=old',deviceId:'owned-device',sDeviceId:'owned-s-device',ursAppId:'owned-urs'}};
const mobileWire=drive('playback.resolve',{trackId:'42',quality:'standard'},[publicAudio],mobileContext).requests[0];assert.equal(JSON.parse(mobileWire.body).header,'{}');assert.equal(mobileWire.headers['x-deviceId'],'owned-device');assert.equal(mobileWire.headers['x-sDeviceId'],'owned-s-device');assert.equal(mobileWire.headers['x-music-u'],'mobile-token');assert(mobileWire.headers.Cookie.includes('MUSIC_A=mobile-a'));assert(mobileWire.headers.Cookie.includes('__csrf=mobile-csrf'));assert(mobileWire.headers.Cookie.includes('resolution=1080x2400'));assert(!Object.keys(mobileWire.sdkConfig).some(key=>/device|cookie|session/i.test(key)));
assertMobileClientCookies(mobileWire.headers.Cookie);
assert(!mobileWire.headers.Cookie.includes('=old'));
assert.equal(mobileWire.headers['x-appver'],mobileClient.appver);
assert.equal(mobileWire.headers['x-buildver'],mobileClient.buildver);
assert.equal(mobileWire.headers['x-channel'],mobileClient.channel);
assert(mobileWire.headers['User-Agent'].startsWith(mobileUserAgentPrefix));
const weapiWire=drive('feature.invoke',{feature:'messages',action:'privateMessages',parameters:{userId:'9'}},[{code:200,msgs:[]}],mobileContext).requests[0];assert.match(weapiWire.sdkConfig.weapiKey,/^[A-Za-z0-9]{16}$/);assert.equal(weapiWire.headers.Referer,'https://music.163.com');assert(weapiWire.headers['User-Agent'].includes('Chrome/124.0.0.0'));
assert.equal(password.result.authenticated,true);assert.equal(sms.result.authenticated,true);assert.equal(imported.result.authenticated,true);
const verificationRequired=drive('feature.invoke',{feature:'security',action:'removeDevice',parameters:{key:'owned-device'}},[{code:401}]);assert.equal(verificationRequired.result.error,'VERIFICATION_REQUIRED');
let unauthorized=clone(plugin['feature.invoke']({feature:'security',action:'removeDevice',parameters:{key:'owned-device'}},clone(signed)));unauthorized=clone(plugin.onResponse('feature.invoke',{status:401,body:'{"code":401}'},unauthorized.state,clone(signed)));assert.equal(unauthorized.error,'AUTH_EXPIRED');
const richArtist=value('artist.get',{artistId:'8'},[{code:200,data:{artist:{id:8,name:'Artist',alias:['Alias'],transNames:['Translated'],musicSize:120,albumSize:20,mvSize:3,identifyTag:['Composer'],identities:['Singer','Composer']},secondaryExpertIdentiy:[{expertIdentiyName:'Writing',expertIdentiyCount:12}]}}]);assert.deepEqual(richArtist.alternateNames,['Alias','Translated']);assert.deepEqual(richArtist.identities,['Composer','Singer']);assert.deepEqual(richArtist.expertise,[{name:'Writing',count:12}]);assert.equal(richArtist.trackCount,120);assert.equal(richArtist.musicVideoCount,3);
const artistPage=value('artist.tracks',{artistId:'8',limit:2},[{code:200,songs:[song(1),song(2),{id:'invalid-artist-track'}],total:1200,more:true}]);assert.deepEqual(artistPage.items.map(track=>track.trackId),['1','2']);assert.equal(artistPage.hasMore,true);
const daily=value('feature.invoke',{feature:'discovery',action:'dailySongs'},[{code:200,data:{dailySongs:[song()],recommendReasons:[{songId:42,reason:'Because you listened'}]}}]);assert.equal(daily.tracks[0].trackId,'42');assert.equal(daily.creatorName,'网易云音乐');assert.equal(daily.recommendations[0].reason,'Because you listened');assert(daily.updatedAtMs>0);
const cardResource=(resourceType,resourceId,extra={})=>({resourceType,resourceId,title:resourceType,singleLineTitle:resourceType,coverImg:'https://p1.music.126.net/cover.jpg',subTitle:'Subtitle',...extra});
const heroResources=[cardResource('dailySongs','daily'),cardResource('fm','42'),cardResource('star','10',{extInfo:{songId:'42'}}),cardResource('similarSong','[42,"7","00042",0,-1]'),cardResource('podcast','90'),cardResource('musicPodcast','91',{programDTO:JSON.stringify({programData:{id:91,name:'Music episode',duration:180000,mainSong:{id:43},radio:{id:70,name:'Radio'},coverUrl:'https://p1.music.126.net/cover.jpg'}})}),cardResource('nonstandard','unusual',{action:'orpheus://playlist/123?source=home'}),cardResource('similarArtist','["8"]'),cardResource('playList','10')];
const heroBlock={positionCode:'PAGE_RECOMMEND_DAILY_RECOMMEND',dslData:{blockResource:{resources:heroResources}}};
const hero=value('feed.home',{},[{code:200,data:{blocks:[heroBlock]}}]);assert.equal(hero.sections[0].layout,'HERO');assert.deepEqual(hero.sections[0].cards.map(card=>card.target.kind),['route','radio','queue','radio','queue','queue','content','content','content']);assert.deepEqual(hero.sections[0].cards[3].target.seedIds,['42','7']);assert.equal(hero.sections[0].cards[0].target.route,'everyday');assert.equal(hero.sections[0].cards[6].target.contentRef.contentId,'123');assert.equal(hero.sections[0].cards[7].target.contentRef.type,'artist');assert.equal(hero.sections[0].cards[8].target.contentRef.type,'playlist');
const heroReversed=value('feed.home',{},[{code:200,data:{blocks:[{...heroBlock,dslData:{blockResource:{resources:heroResources.toReversed()}}}]}}]);assert.deepEqual(heroReversed.sections[0].cards.map(card=>card.id),hero.sections[0].cards.map(card=>card.id).toReversed());
const largeSnapshotHome=drive('feed.home',{},[{code:200,data:{blocks:[{positionCode:'PAGE_RECOMMEND_RADAR',dslData:{blockResource:{resources:Array.from({length:100},(_,index)=>cardResource('playList',String(1000+index),{title:'Visible playlist '.repeat(43),resourceExtInfo:{coverText:['Cover caption '.repeat(45)]}}))}}}]}}],withSnapshot);assert.equal(largeSnapshotHome.result.error,undefined);assert.equal(largeSnapshotHome.result.result.sections[0].cards.length,100);assert(Buffer.byteLength(JSON.stringify(largeSnapshotHome.result))<256*1024);assert.equal(largeSnapshotHome.result.storage.playlistShuffleSnapshot,undefined);assert.equal(largeSnapshotHome.result.storage.cookie,signed.config.cookie);
const homeQueue=drive('feature.invoke',{feature:'discovery',action:'homePlayback',parameters:{kind:'intelligence',songId:'42',playlistId:'10'}},[{code:200,songs:[song()]},{code:200,data:[{songInfo:song(43)}]}]);
assert.equal(homeQueue.result.error,undefined);
assert.deepEqual(homeQueue.result.result.tracks.map(track=>track.trackId),['42','43']);
assert.equal(homeQueue.requests[0].errorResponse,true);
assert.equal(homeQueue.requests[1].sdkConfig.mode,'api');
assert.equal(new URL(homeQueue.requests[1].url).pathname,'/api/playmode/intelligence/list');
assert.deepEqual(JSON.parse(homeQueue.requests[1].body),{songId:'42',type:'fromPlayOne',playlistId:'10',startMusicId:'42',count:1});
for(const recommendationCount of [100,149]){
 const recommendations=Array.from({length:recommendationCount},(_,index)=>song(1000+index));
 const completeQueue=value('feature.invoke',{feature:'discovery',action:'homePlayback',parameters:{kind:'intelligence',songId:'42',playlistId:'10'}},[{code:200,songs:[song()]},{code:200,data:recommendations.map(songInfo=>({songInfo}))}]);
 assert.equal(completeQueue.tracks.length,recommendationCount+1);
 assert.deepEqual(completeQueue.tracks.map(track=>track.trackId),['42',...recommendations.map(track=>String(track.id))]);
}
for(const seedReply of [{code:200,songs:[]},{code:404}]){
 const missingSeed=value('feature.invoke',{feature:'discovery',action:'homePlayback',parameters:{kind:'intelligence',songId:'42',playlistId:'10'}},[seedReply,{code:200,data:[{songInfo:song(43)}]}]);
 assert.deepEqual(missingSeed.tracks.map(track=>track.trackId),['43']);
}
let failedSeed=clone(plugin['feature.invoke']({feature:'discovery',action:'homePlayback',parameters:{kind:'intelligence',songId:'42',playlistId:'10'}},clone(signed)));
failedSeed=clone(plugin.onResponse('feature.invoke',{status:0,body:'',error:'TIMEOUT'},failedSeed.state,clone(signed)));
assert.equal(failedSeed.request.sdkConfig.mode,'api');
failedSeed=clone(plugin.onResponse('feature.invoke',{status:200,body:JSON.stringify({code:200,data:[{songInfo:song(43)}]})},failedSeed.state,clone(signed)));
assert.deepEqual(failedSeed.result.tracks.map(track=>track.trackId),['43']);
const unavailableIntelligence=drive('feature.invoke',{feature:'discovery',action:'homePlayback',parameters:{kind:'intelligence',songId:'42',playlistId:'10'}},[{code:200,songs:[]},{code:500}]);
assert.equal(unavailableIntelligence.result.error,'UNAVAILABLE');
const podcastQueue=value('feature.invoke',{feature:'discovery',action:'homePlayback',parameters:{kind:'podcast',programId:'90'}},[{code:200,program:{id:90,name:'Episode',mainSong:{id:43},radio:{id:70,name:'Radio'},dj:{nickname:'Host'}}}]);assert.equal(podcastQueue.mediaType,'episode');assert.equal(podcastQueue.tracks[0].title,'Episode');assert.equal(podcastQueue.tracks[0].trackId,'43');
const inlineQueue=value('feature.invoke',{feature:'discovery',action:'homePlayback',parameters:hero.sections[0].cards[5].target.parameters},[]);assert.equal(inlineQueue.mediaType,'episode');assert.equal(inlineQueue.tracks[0].title,'Music episode');
// Preserve the old native home parser's permissive container and strict route cases in the producer.
const pureScope=vm.createContext({Date});vm.runInContext(['protocol','core','projections','history','effects','features'].map(name=>readFileSync(new URL('src/'+name+'.js',import.meta.url),'utf8')).join('\n'),pureScope);
const pure=expression=>clone(vm.runInContext(expression,pureScope));
assert.equal(pure('wirePayload({playlistId:"9007199254740993",songId:"9223372036854775807",header:{playlistId:"42"}},"eapi",["playlistId","songId"])'),'{"playlistId":9007199254740993,"songId":9223372036854775807,"header":{"playlistId":"42"}}');
for(const fields of [['other'],['playlistId','playlistId'],['playlistId','songId','other'],'playlistId'])assert.throws(()=>pure('wirePayload({playlistId:"42",songId:"43"},"eapi",'+JSON.stringify(fields)+')'),error=>error.sourceCode==='INVALID_RESPONSE');
for(const value of [42,'0','01','-1','1e3','9223372036854775808','42,"injected":true'])assert.throws(()=>pure('wirePayload({playlistId:'+JSON.stringify(value)+'},"eapi",["playlistId"])'),error=>error.sourceCode==='INVALID_RESPONSE');
assert.throws(()=>pure('wirePayload({playlistId:"42"},"weapi",["playlistId"])'),error=>error.sourceCode==='INVALID_RESPONSE');

// Large quoted Home DSL strings must not create one retained string per character.
assertLargeJSON(pureScope);
for(const quoted of ['"', '\\', '\\"', '\\\\"', 'end\\', '9223372036854775806', '\u2028中文']){const raw=JSON.stringify({text:quoted,unsafe:'UNSAFE_ID'}).replace('"UNSAFE_ID"','-9223372036854775808');pureScope.quotedJsonFixture=raw;const parsed=pure('parseJSON(quotedJsonFixture)');assert.equal(parsed.text,quoted);assert.equal(parsed.unsafe,'-9223372036854775808');}delete pureScope.quotedJsonFixture;
for(const malformed of ['{"text":"unterminated}', '{"text":"escape\\"}', '{"number":01}', '{"number":1e}']){pureScope.malformedJsonFixture=malformed;assert.throws(()=>pure('parseJSON(malformedJsonFixture)'));}delete pureScope.malformedJsonFixture;
assert.deepEqual(pure('homeIdentifiers(\'["42",7,"00042",123,"7",null,-1,0,"null",true,{},[],1.5,"1e3"]\')'),['42','7','123']);
for(const bad of [null,'','null','[]','{}','[false]','not json'])assert.deepEqual(pure('homeIdentifiers('+JSON.stringify(bad)+')'),[]);
for(const route of ['orpheus://playlist/123?source=home','orpheus://playlist/123/','orpheus://nm/playlist/detail?id=123&source=home','orpheus://nm/playlist/detail?source=home&id=%31%32%33'])assert.equal(pure('homePlaylistLink('+JSON.stringify(route)+')'),'123');
for(const route of [null,'','123','https://playlist/123','orpheus://playlist/0','orpheus://playlist/-1','orpheus://playlist/123/456','orpheus://user@playlist/123','orpheus://playlist:80/123','orpheus://nm/playlist/detail?id=123&id=456','orpheus://nm/playlist/detail?id=%XX','orpheus://album/123'])assert.equal(pure('homePlaylistLink('+JSON.stringify(route)+')'),null);
assert.equal(pure('homeBlockData({positionCode:"AD",dslData:{blockResource:{resources:[{}]}}})'),null);assert.equal(pure('homeBlockData({positionCode:"PAGE_RECOMMEND_MY_SHEET",dslData:{blockResource:{resources:[{resourceType:"add"}]}}})'),null);
for(const invalid of [null,[],false,{}, {metadata:{enabled:true}}])assert.equal(pure('homeBlockData('+JSON.stringify({positionCode:'PAGE_RECOMMEND_DAILY_RECOMMEND',dslData:invalid})+')'),null);
const radioContainer={positionCode:'PAGE_RECOMMEND_RADAR',dslData:{template:{blockResource:{title:'Featured',blockResource:[{}]}}}};assert.equal(pure('homeBlockData('+JSON.stringify(radioContainer)+')').title,'Featured');
for(const invalid of [null,[],{},42,true,'','  '])assert.equal(pure('homeBlockTitle('+JSON.stringify({header:{title:invalid}})+',"PAGE_RECOMMEND_PRIVATE_RCMD_SONG")'),'');assert.equal(pure('homeBlockTitle({title:"  Playlists  "},"PAGE_RECOMMEND_RADAR")'),'  Playlists  ');
let refreshedSms=0,composeCount=0;
const smsRefresh=flow('requestMobileSmsCode',{phone:'13800000000'},request=>{const path=new URL(request.url).pathname;if(path.endsWith('/ini'))return {status:200,body:'{"code":200,"data":{"appId":"same-app-id"}}'};if(path.endsWith('/send')){const data=JSON.parse(request.body);assert.equal(data.parameters.appId,'same-app-id');assert.equal(data.parameters.username,'13800000000');return {status:200,body:JSON.stringify({code:12020,data:{upCode:'10690000',upMessage:'challenge-'+(++refreshedSms)}})};}if(path.endsWith('/check')){assert.equal(JSON.parse(request.body).parameters.upMsg,'challenge-2');return {status:200,body:'{"code":200,"data":{"token":"private-token"}}'};}return {status:200,body:JSON.stringify(profile),setCookies:['MUSIC_U=refreshed-login; Path=/']};},effect=>effect.type==='sms.compose'?(++composeCount===1?{status:'retry'}:{status:'sent'}):security,entropy);assert.equal(refreshedSms,2);assert.equal(smsRefresh.result.authenticated,true);
const pageLogin=flow('openPage',{page:'SecurityCenter'},()=>assert.fail('Web effect owns network'),()=>({loginRequested:true,cookie:'MUSIC_U=untrusted-partial'}),entropy);assert.equal(pageLogin.result.status,'login_required');assert.equal(pageLogin.storage.cookie,undefined);
// Mobile login accepts only fresh response identity; optional tokens never revive an old account.
const committedCookies=pure('(()=>{const state={store:{cookie:"MUSIC_U=old-account; MUSIC_A=old-a"},loginCsrf:"request-csrf"};commitMobileCookies({setCookies:["MUSIC_U=new-account; Path=/","MUSIC_A=fresh-a; Path=/"],headers:{"X-Refresh-Token":"refresh-session"}},state,{config:{},storage:{}});return state.store;})()');assert.equal(committedCookies.cookie,'MUSIC_U=new-account; MUSIC_A=fresh-a; __csrf=request-csrf');assert.equal(committedCookies.refreshToken,'refresh-session');
const optionalCookies=pure('(()=>{const state={store:{cookie:"MUSIC_U=old-account; MUSIC_A=old-a",refreshToken:"old-refresh"},loginCsrf:"request-csrf"};commitMobileCookies({setCookies:["MUSIC_U=new-account; Path=/","__csrf=response-csrf; Path=/"]},state,{config:{},storage:{}});return state.store;})()');assert.equal(optionalCookies.cookie,'MUSIC_U=new-account; __csrf=response-csrf');assert.equal(optionalCookies.refreshToken,'');assert.equal(optionalCookies.musicA,'');
for(const cookies of [[],['MUSIC_U=; Path=/'],['MUSIC_U=new-account; Path=/','MUSIC_U=; Path=/'],['MUSIC_U=new-account; Max-Age=0']])assert.throws(()=>pure('commitMobileCookies('+JSON.stringify({setCookies:cookies})+',{store:{cookie:"MUSIC_U=old-account"},loginCsrf:"request-csrf"},{config:{},storage:{}})'),error=>error.sourceCode==='AUTH_REQUIRED');
for(const config of [{...mobileHistoryContext.config,ursAppId:''},{...mobileHistoryContext.config,deviceId:''}]){const skipped=flow('recordPlaybackStart',historyParameters,request=>{assert.equal(new URL(request.url).hostname,'interface.music.163.com');return {status:200,body:'{"code":200}'};},()=>assert.fail('Unavailable mobile identity must skip NCBL'),{...clone(mobileHistoryContext),config});assert.equal(skipped.result.ncbl.skipped,true);assert.equal(skipped.result.httpAccepted,true);}
// Web sessions report desktop NCBL (_plv/_pld); the old Web weblog did not count listening time or rank.
const pcHistoryContext={...clone(entropy),config:{cookie:'MUSIC_U=web-fixture; __csrf=web-csrf; os=pc',sessionType:'web'},device:{osVersion:'16',model:'Fixture Device',brand:'Fixture',buildId:'TEST',resolution:'1080x2400'}};
let pcStartMeta=null;
const pcHistoryStart=flow('recordPlaybackStart',historyParameters,request=>{
 assert.equal(request.url,'https://clientlog3.music.163.com/api/clientlog/encrypt/upload?multiupload=true');assert.equal(request.method,'POST');assert.equal(request.bodyEncoding,'base64');assert.equal(request.errorResponse,true);
 assert.match(request.headers['Content-Type'],/^multipart\/form-data; boundary=[0-9a-f]{32}$/);assert.equal(request.headers.Referer,'https://music.163.com/di');assert.match(request.headers['User-Agent'],/NeteaseMusicDesktop\/3\.1\.35$/);assert.equal(request.headers['Accept-Encoding'],undefined);
 const cookie=request.headers.Cookie;assert.match(cookie,/(?:^|; )MUSIC_U=web-fixture(?:;|$)/);assert.match(cookie,/(?:^|; )__csrf=web-csrf(?:;|$)/);assert.match(cookie,/(?:^|; )os=pc(?:;|$)/);assert.match(cookie,/(?:^|; )appver=3\.1\.35\.205293(?:;|$)/);assert.match(cookie,/(?:^|; )WNMCID=[a-z]{6}\.[0-9]+\.01\.0(?:;|$)/);
 const serialized=Buffer.from(request.body,'base64').toString('latin1'),fileName=serialized.match(/filename="([^"]+)"/)[1];assert.match(fileName,/^op_\d+_0_\d+$/);assert(serialized.includes('PC-NCBL-FIXTURE'));
 return {status:200,body:JSON.stringify({code:200,data:{successfiles:[fileName]}})};
},effect=>{
 assert.equal(effect.type,'sdk.call');assert.equal(effect.parameters.name,'netease.history');
 const args=effect.parameters.arguments;pcStartMeta=args.meta;assert.equal(args.meta.MUSIC_U,'web-fixture');assert.equal(args.meta.os,'pc');assert.equal(args.meta.appver,'3.1.35.205293');assert.equal(args.meta.deviceId,'');assert.equal(args.meta.URS_APPID,undefined);
 assert.match(args.meta.WNMCID,/^[a-z]{6}\.[0-9]+\.01\.0$/);assert.match(args.meta._ntes_nuid,/^[0-9a-f]{32}$/);assert.match(args.meta._ntes_nnid,/^[0-9a-f]{32},[0-9]{13}$/);
 const [ts,event,json]=Buffer.from(args.recordBase64,'base64').toString('utf8').split('\u0001');assert.equal(ts,'1700000000');assert.equal(event,'_plv');
 const data=JSON.parse(json);assert.equal(data.id,'42');assert.equal(data.sourceId,'10');assert.equal(data.source,'list');assert.equal(data.type,'song');assert.equal(data.sourcetype,'track');assert.equal(data.resource_time,180);assert.equal(data.bitrate,320);assert.equal(data.bitrate_level,'exhigh');assert.equal(data.channel,'netease');assert.equal(data.app_mode,2);assert.equal(data.fee,1);assert.equal(data.file,4);
 assert(data._addrefer.includes('[1700000000000#933#3.1.35#205293#c9156c3]')&&data._addrefer.includes('cell_pc_songlist_song'));assert.equal(data._multirefers.length,5);assert(data._multirefers[2].includes('我喜欢的音乐'));
 return {bodyBase64:Buffer.from('PC-NCBL-FIXTURE').toString('base64')};
},pcHistoryContext);
assert.equal(pcHistoryStart.result.httpAccepted,true);assert.equal(pcHistoryStart.result.ncbl.fileAccepted,true);assert.equal(pcHistoryStart.requests.length,1);assert.equal(pcHistoryStart.effects.length,1);assert.equal(pcHistoryStart.storage.pcHistorySequence,undefined);
const pcHistoryEnd=flow('recordPlaybackDuration',{...historyParameters,endedAtMs:1700000060500,playedDurationMs:60500,timeSeconds:60,endReason:'playend'},request=>{
 assert.equal(request.url,'https://clientlog3.music.163.com/api/clientlog/encrypt/upload?multiupload=true');assert.equal(request.headers.Referer,'https://music.163.com/di');
 const serialized=Buffer.from(request.body,'base64').toString('latin1'),fileName=serialized.match(/filename="([^"]+)"/)[1];assert.match(fileName,/^op_\d+_0_\d+$/);assert(serialized.includes('PC-NCBL-FIXTURE'));
 return {status:200,body:JSON.stringify({code:200,data:{successfiles:[fileName]}})};
},effect=>{
 const args=effect.parameters.arguments;assert.equal(effect.parameters.name,'netease.history');assert.equal(args.meta.MUSIC_U,'web-fixture');assert.equal(args.meta.WNMCID,pcStartMeta.WNMCID);assert.equal(args.meta._ntes_nuid,pcStartMeta._ntes_nuid);
 const [ts,event,json]=Buffer.from(args.recordBase64,'base64').toString('utf8').split('\u0001');assert.equal(ts,'1700000060');assert.equal(event,'_pld');
 const data=JSON.parse(json);assert.equal(data.id,'42');assert.equal(data.sourceId,'10');assert.equal(data.source,'list');assert.equal(data.time,60);assert.equal(data.realtime,60);assert.equal(data.resource_time,180);assert.equal(data.end,'playend');assert.equal(data.app_mode,1);assert.equal(data.sourcetype,'track');assert(data._addrefer.includes('[1700000060500#616#3.1.35#205293#c9156c3]')&&data._addrefer.includes('btn_pc_cover_play'));
 return {bodyBase64:Buffer.from('PC-NCBL-FIXTURE').toString('base64')};
},{...clone(pcHistoryContext),storage:pcHistoryStart.storage});
assert.equal(pcHistoryEnd.result.ncbl.fileAccepted,true);assert.equal(pcHistoryEnd.result.httpAccepted,true);assert.equal(JSON.parse(pcHistoryEnd.storage.ncblSessions).length,0);assert.equal(pcHistoryEnd.storage.ncblEnding,undefined);assert.equal(pcHistoryEnd.storage.pcHistorySequence,undefined);
// Manual Web sessions without explicit sessionType (full cookie or bare MUSIC_U) also report via PC NCBL.
for(const manualCookie of ['MUSIC_U=manual-web-token','bare-web-token']){
 const manualStart=flow('recordPlaybackStart',historyParameters,request=>{
  assert.equal(new URL(request.url).host,'clientlog3.music.163.com');
  const fileName=Buffer.from(request.body,'base64').toString('latin1').match(/filename="([^"]+)"/)[1];
  return {status:200,body:JSON.stringify({code:200,data:{successfiles:[fileName]}})};
 },()=>({bodyBase64:Buffer.from('PC-NCBL-FIXTURE').toString('base64')}),{...clone(entropy),config:{cookie:manualCookie}});
 assert.equal(manualStart.result.ncbl.fileAccepted,true);assert.equal(manualStart.requests.length,1);
}
// Missing durationMs must not clamp played duration to 1s; over-length plays clamp to song duration; sub-second skips report 0s.
const unknownDurationParams={songId:'42',source:'track',sourceId:'42',startedAtMs:1700000000000,title:'Fixture song',artist:'Fixture artist'};
const pcUnknownStart=flow('recordPlaybackStart',unknownDurationParams,request=>{
 const fileName=Buffer.from(request.body,'base64').toString('latin1').match(/filename="([^"]+)"/)[1];
 return {status:200,body:JSON.stringify({code:200,data:{successfiles:[fileName]}})};
},effect=>{
 const data=JSON.parse(Buffer.from(effect.parameters.arguments.recordBase64,'base64').toString('utf8').split('\u0001')[2]);
 assert.equal(data.resource_time,0);return {bodyBase64:Buffer.from('PC-NCBL-FIXTURE').toString('base64')};
},pcHistoryContext);
flow('recordPlaybackDuration',{...unknownDurationParams,endedAtMs:1700000200000,playedDurationMs:200000,timeSeconds:200,endReason:'playend'},request=>{
 const fileName=Buffer.from(request.body,'base64').toString('latin1').match(/filename="([^"]+)"/)[1];
 return {status:200,body:JSON.stringify({code:200,data:{successfiles:[fileName]}})};
},effect=>{
 const data=JSON.parse(Buffer.from(effect.parameters.arguments.recordBase64,'base64').toString('utf8').split('\u0001')[2]);
 assert.equal(data.time,200);assert.equal(data.realtime,200);assert.equal(data.resource_time,200);
 return {bodyBase64:Buffer.from('PC-NCBL-FIXTURE').toString('base64')};
},{...clone(pcHistoryContext),storage:pcUnknownStart.storage});
for(const [playedDurationMs,timeSeconds,expected] of [[240000,240,180],[200,0,0]]){
 flow('recordPlaybackDuration',{...historyParameters,endedAtMs:1700000060500,playedDurationMs,timeSeconds,endReason:'ui'},request=>{
  const fileName=Buffer.from(request.body,'base64').toString('latin1').match(/filename="([^"]+)"/)[1];
  return {status:200,body:JSON.stringify({code:200,data:{successfiles:[fileName]}})};
 },effect=>{
  const data=JSON.parse(Buffer.from(effect.parameters.arguments.recordBase64,'base64').toString('utf8').split('\u0001')[2]);
  assert.equal(data.time,expected);assert.equal(data.realtime,expected);assert.equal(data.resource_time,180);
  return {bodyBase64:Buffer.from('PC-NCBL-FIXTURE').toString('base64')};
 },{...clone(pcHistoryContext),storage:pcHistoryStart.storage});
}
// Cookie normalization avoids duplicate appver suffixes, rejects non-ASCII header values, and isolates Android cookie fields from PC headers.
for(const [cookieValue,expectedAppver,expectedUaVersion] of [
 ['MUSIC_U=web-fixture; os=pc; appver=3.1.35.205293; mobilename=小米15; osver=Win中文','3.1.35.205293','3.1.35'],
 ['MUSIC_U=web-fixture; os=pc; appver=3.2.1; versioncode=206000','3.2.1.206000','3.2.1'],
 ['MUSIC_U=web-fixture; os=android; appver=9.6.43; versioncode=9006043; osver=14; mobilename=Pixel 9','3.1.35.205293','3.1.35'],
]){
 flow('recordPlaybackStart',historyParameters,request=>{
  for(const [name,value] of Object.entries(request.headers))assert(!/[^\x20-\x7e]/.test(value),`Header ${name} must remain printable ASCII`);
  assert.match(request.headers.Cookie,new RegExp(`(?:^|; )appver=${expectedAppver.replace(/\./g,'\\.')}(?:;|$)`));
  assert(request.headers['User-Agent'].endsWith(`NeteaseMusicDesktop/${expectedUaVersion}`));
  const fileName=Buffer.from(request.body,'base64').toString('latin1').match(/filename="([^"]+)"/)[1];
  return {status:200,body:JSON.stringify({code:200,data:{successfiles:[fileName]}})};
 },effect=>{
  const meta=effect.parameters.arguments.meta;assert.equal(meta.appver,expectedAppver);assert.equal(meta.os,'pc');assert.equal(meta.mode,'');
  return {bodyBase64:Buffer.from('PC-NCBL-FIXTURE').toString('base64')};
 },{...clone(pcHistoryContext),config:{cookie:cookieValue,sessionType:'web'}});
}
const pcChangedAccount=clone(plugin['feature.invoke']({feature:'history',action:'recordPlaybackDuration',parameters:{...historyParameters,timeSeconds:1}},{...clone(pcHistoryContext),config:{...pcHistoryContext.config,cookie:'MUSIC_U=replacement-web'},storage:{...pcHistoryStart.storage,cookie:'MUSIC_U=replacement-web'}}));assert.equal(pcChangedAccount.error,'CANCELLED');assert.equal(pcChangedAccount.request,undefined);
const pcCancelledEnd=flow('recordPlaybackDuration',{...historyParameters,endedAtMs:1700000060500,playedDurationMs:60500,timeSeconds:60,endReason:'playend'},()=>assert.fail('Cancelled encode must not upload'),()=>({ok:false,code:'CANCELLED'}),{...clone(pcHistoryContext),storage:pcHistoryStart.storage});assert.equal(pcCancelledEnd.result.status,'cancelled');assert.equal(pcCancelledEnd.storage.ncblEnding,undefined);
const pcFailedCodec=flow('recordPlaybackDuration',{...historyParameters,endedAtMs:1700000060500,playedDurationMs:60500,timeSeconds:60,endReason:'playend'},request=>{assert(new URL(request.url).pathname.endsWith('/feedback/weblog'));return {status:200,body:'{"code":200}'};},()=>({ok:false,code:'UNAVAILABLE'}),{...clone(pcHistoryContext),storage:pcHistoryStart.storage});assert.equal(pcFailedCodec.result.httpAccepted,true);assert.equal(pcFailedCodec.result.ncbl.fileAccepted,false);assert.equal(pcFailedCodec.storage.ncblEnding,undefined);
const pcNetworkError=flow('recordPlaybackDuration',{...historyParameters,endedAtMs:1700000060500,playedDurationMs:60500,timeSeconds:60,endReason:'playend'},()=>({status:0,body:'',error:'NETWORK'}),()=>({bodyBase64:Buffer.from('PC-NCBL-FIXTURE').toString('base64')}),{...clone(pcHistoryContext),storage:pcHistoryStart.storage});assert.equal(pcNetworkError.result.httpAccepted,false);assert.equal(pcNetworkError.result.ncbl.fileAccepted,false);assert.equal(pcNetworkError.result.failureReason,'NETWORK');assert.equal(pcNetworkError.storage.ncblEnding,undefined);
const pcReceiptMissing=flow('recordPlaybackStart',historyParameters,()=>({status:200,body:'{"code":200,"data":{"successfiles":["other"]}}'}),()=>({bodyBase64:Buffer.from('PC-NCBL-FIXTURE').toString('base64')}),pcHistoryContext);
assert.equal(pcReceiptMissing.result.ncbl.fileAccepted,false);assert.equal(pcReceiptMissing.result.failureReason,'UNAVAILABLE');
const pcReceiptUnparseable=flow('recordPlaybackStart',historyParameters,()=>({status:200,body:'not-json'}),()=>({bodyBase64:Buffer.from('PC-NCBL-FIXTURE').toString('base64')}),pcHistoryContext);
assert.equal(pcReceiptUnparseable.result.ncbl.fileAccepted,false);
const changedAccount=clone(plugin['feature.invoke']({feature:'history',action:'recordPlaybackDuration',parameters:{...historyParameters,timeSeconds:1}},{...clone(mobileHistoryContext),config:{...mobileHistoryContext.config,cookie:'MUSIC_U=replacement-account'},storage:{...historyStart.storage,cookie:'MUSIC_U=replacement-account'}}));assert.equal(changedAccount.error,'CANCELLED');assert.equal(changedAccount.request,undefined);
const historyReceiptMissing=flow('recordPlaybackStart',historyParameters,()=>({status:200,body:'{"code":200,"data":{"successfiles":["different-file"]}}'}),()=>({bodyBase64:'AAEC'}),mobileHistoryContext);assert.equal(historyReceiptMissing.result.ncbl.fileAccepted,false);
// Native protocol fixtures move with the source business rather than remaining in host repositories.
const featureValue=(action,parameters,replies,context=signed)=>value('feature.invoke',{feature:Object.keys(manifest.features).find(key=>manifest.features[key].includes(action)),action,parameters},replies,context);
const featureError=(action,parameters,replies,context=signed)=>drive('feature.invoke',{feature:Object.keys(manifest.features).find(key=>manifest.features[key].includes(action)),action,parameters},replies,context).result.error;
const homeFirst=drive('feed.home',{},[{code:200,data:{blocks:[heroBlock],hasMore:true,cursor:1,blockCodeOrderList:'["PAGE_RECOMMEND_RADAR"]',callbackParameters:'callback-state'}}]);assert.equal(homeFirst.result.result.hasMore,true);const homeBody=JSON.parse(homeFirst.requests[0].body);assert.equal(homeBody.pageCode,'HOME_RECOMMEND_PAGE');assert.equal(homeBody.clientCacheBlockCode,'[]');assert.equal(homeBody.isFirstScreen,'true');assert.equal(JSON.parse(homeBody.extJson).firstRequestPerLaunch,true);assert.equal(homeBody.header,'{}');
const homeAd=JSON.parse(homeBody.adExtJson);
assert.equal(homeAd.newAgent,homeFirst.requests[0].headers['User-Agent']);
assert.equal(homeAd.useragent,homeAd.newAgent);
const radarBlock={positionCode:'PAGE_RECOMMEND_RADAR',dslData:{template:{blockResource:{title:'Radar',blockResource:[cardResource('playList','99')]}}}};
const homeSecond=drive('feed.home',{cursor:homeFirst.result.result.nextCursor,offset:30},[{code:200,data:{blocks:[heroBlock,radarBlock],hasMore:false,cursor:2}}]);assert.deepEqual(homeSecond.result.result.sections.map(section=>section.id),['PAGE_RECOMMEND_RADAR']);assert.equal(homeSecond.result.result.hasMore,false);const continuedHomeBody=JSON.parse(homeSecond.requests[0].body);assert.equal(continuedHomeBody.cursor,'1');assert.equal(continuedHomeBody.blockCodeOrderList,'["PAGE_RECOMMEND_RADAR"]');assert.deepEqual(JSON.parse(continuedHomeBody.loadedPositionCodes),['PAGE_RECOMMEND_DAILY_RECOMMEND']);assert.equal(continuedHomeBody.callbackParameters,'callback-state');assert.equal(continuedHomeBody.isFirstScreen,'false');assert.equal(JSON.parse(continuedHomeBody.extJson).refreshAction,'loadMore');
assert.equal(drive('feed.home',{},[{code:200,data:{blocks:[],hasMore:true,cursor:1}}]).result.error,'INVALID_RESPONSE');assert.equal(drive('feed.home',{cursor:homeFirst.result.result.nextCursor},[{code:200,data:{blocks:[],hasMore:true,cursor:1,blockCodeOrderList:['PAGE_RECOMMEND_RADAR']}}]).result.error,'INVALID_RESPONSE');
const filteredHome=value('feed.home',{},[{code:200,data:{blocks:[{positionCode:'AD'}],hasMore:true,cursor:1,blockCodeOrderList:['PAGE_RECOMMEND_RADAR']}}]);assert.deepEqual(filteredHome.sections,[]);assert.equal(filteredHome.hasMore,true);
const officialMessageRows=[{userInfoVO:{userInfoDetailList:[{userId:9003,nickname:'Secretary',avatarUrl:'https://p1.music.126.net/secretary.png',avatarDetail:{identityIconUrl:'https://p1.music.126.net/verified.png'}}]},lastMsg:{time:2000,briefText:'Shared an album'},msgCountVO:{unreadCount:3}},{userInfoVO:{userInfoDetailList:[{userId:100,nickname:'Underlying account'}]},lastMsg:{time:1000,briefText:'Notice',noticeAccountFlag:true,noticeAccount:{name:'Music Benefits',avatarUrl:'https://p1.music.126.net/notice.png'}}}];
const officialMessage=drive('feature.invoke',{feature:'messages',action:'officialConversations',parameters:{before:123456789,limit:20}},[{code:200,data:{more:true,records:JSON.stringify(officialMessageRows)}}]);const aggregation=JSON.parse(JSON.parse(officialMessage.requests[0].body).dialogueAggregationQueryMeta);assert.deepEqual(aggregation,{aggregationType:1,relatedId:8888,time:123456789,limit:20});assert.equal(officialMessage.result.result.nextTime,1000);assert.equal(officialMessage.result.result.conversations[0].fromUser.id,'9003');assert.equal(officialMessage.result.result.conversations[0].unreadCount,3);assert.equal(officialMessage.result.result.conversations[1].fromUser.nickname,'Underlying account');assert.equal(featureValue('officialConversations',{},[{code:200,data:{more:true,records:[]}}]).hasMore,false);
const devices=featureValue('devices',{},[{code:200,data:{userDeviceList:[{deviceKey:'old-key',deviceName:'Old phone',ifLoginDevice:false},{deviceKey:'current-key',deviceName:'Current phone',ifLoginDevice:true},{}]}}]);assert.equal(devices[0].key,'current-key');assert.equal(devices[0].current,true);assert.equal(devices.length,2);
const authorizations=featureValue('authorizations',{},[{code:200,data:{records:[{clientId:'client-1',clientName:'Music app',accessToken:'secret'},{clientName:'invalid'}],page:{cursor:'next-page',more:true}}}]);assert.equal(authorizations.cursor,'next-page');assert.equal(authorizations.records[0].name,'Music app');assert(!JSON.stringify(authorizations).includes('secret'));
const bindings=featureValue('bindings',{userId:'7'},[{code:200,bindings:[{type:5,tokenJsonStr:'{"nickname":"Bound profile","access_token":"secret"}'}]}]);assert.equal(bindings[0].displayName,'Bound profile');assert(!JSON.stringify(bindings).includes('secret'));
const cloudPageFixture=featureValue('cloudSongs',{offset:200},[{code:200,count:204,size:42,maxSize:99,hasMore:true,data:[{songId:1,songName:'First',simpleSong:{...alternateOrigin,id:1}},null,{}, {songId:2,songName:'Second',simpleSong:alternateOrigin}]}]);assert.deepEqual(cloudPageFixture.songs.map(song=>song.id),['1','2']);assert.deepEqual(cloudPageFixture.songs.map(song=>song.hasAlternateVersion),[undefined,undefined]);assert.equal(cloudPageFixture.nextOffset,204);assert.equal(cloudPageFixture.usedSize,42);assert.equal(cloudPageFixture.hasMore,true);assert.equal(featureError('cloudSongs',{offset:200},[{code:200,data:[],hasMore:true}]),'INVALID_RESPONSE');
const programRows=featureValue('podcastPrograms',{id:'70',offset:10},[{code:200,count:14,programs:[{id:10},null,{}, {id:11}]}]);assert.deepEqual(programRows.programs.map(program=>program.id),['10','11']);assert.equal(programRows.fetchedCount,4);assert.equal(programRows.hasMore,false);
const subscriptionRows=featureValue('subscribedPodcasts',{},[{code:200,total:10,djRadios:[{id:1},null,{}, {id:0}]}]);assert.equal(subscriptionRows.fetchedCount,4);assert.equal(subscriptionRows.hasMore,true);assert.deepEqual(subscriptionRows.podcasts.map(podcast=>podcast.id),['1']);assert.equal(featureError('podcastPrograms',{id:'70'},[{code:200,programs:[],more:true}]),'INVALID_RESPONSE');
const createdPodcast=(cursor,replies,context=signed)=>drive('feature.invoke',{feature:'podcasts',action:'createdPodcasts',parameters:{cursor,limit:2}},replies,context);
const ownedPodcast={voiceListId:'9223372036854775807',voiceListName:'Private collection',coverUrl:'http://p1.music.126.net/cover.jpg',
 creatorId:7,userName:'Fixture host',desc:'Fixture description',voiceCount:3,privacy:true,createTime:1700000000100,lastProgramCreateTime:1700000000200};
const createdFirst=createdPodcast(undefined,[{code:200,data:{data:[null,ownedPodcast],hasMore:true,count:3}}]);
assert.equal(new URL(createdFirst.requests[0].url).pathname,'/weapi/social/my/created/voicelist/v1');
assert.deepEqual(JSON.parse(createdFirst.requests[0].body),{limit:2,needFee:true});
const createdFirstPage=createdFirst.result.result,createdCursor=createdFirstPage.nextCursor;
assert.equal(createdFirstPage.fetchedCount,2);
assert.equal(createdFirstPage.totalCount,3);
assert.equal(createdFirstPage.hasMore,true);
assert.deepEqual(createdFirstPage.podcasts.map(row=>[row.id,row.name,row.isPrivate,row.programCount,row.host.id,row.picUrl]),
 [['9223372036854775807','Private collection',true,3,'7','https://p1.music.126.net/cover.jpg']]);
const createdLast=createdPodcast(createdCursor,[{code:200,data:{data:[{...ownedPodcast,voiceListId:4,privacy:false}],hasMore:false,count:3}}]);
assert.deepEqual(JSON.parse(createdLast.requests[0].body),{limit:2,needFee:true,lastPodcastId:'9223372036854775807',
 lastProgramCreateTime:1700000000200,createTime:1700000000100});
assert.equal(createdLast.result.result.nextCursor,null);
assert.equal(createdLast.result.result.podcasts[0].isPrivate,false);
assert.equal(createdPodcast(undefined,[],anonymous).result.error,'AUTH_REQUIRED');
assert.equal(createdPodcast('malformed',[]).result.error,'INVALID_RESPONSE');
assert.equal(createdPodcast(createdCursor,[{code:200,data:{data:[ownedPodcast],hasMore:true}}]).result.error,'INVALID_RESPONSE');
assert.equal(createdPodcast(undefined,[{code:200,data:{data:[],hasMore:true}}]).result.error,'INVALID_RESPONSE');
assert.deepEqual(createdPodcast(undefined,[{code:200,data:{count:0,hasMore:false}}]).result.result,
 {podcasts:[],hasMore:false,totalCount:0,fetchedCount:0,nextCursor:null});
const ownedPodcastDetail={id:'70',kind:'voiceCollection'};
assert.equal(featureError('podcastDetail',ownedPodcastDetail,[],anonymous),'AUTH_REQUIRED');
assert.equal(featureError('podcastPrograms',ownedPodcastDetail,[],anonymous),'AUTH_REQUIRED');
assert.equal(featureError('podcastDetail',ownedPodcastDetail,[{code:200,data:{id:71}}]),'INVALID_RESPONSE');
const privateDetail=featureValue('podcastDetail',ownedPodcastDetail,[
 {code:200,data:{id:70,name:'Private collection',privacy:true}},
 {code:200,count:1,programs:[{id:30,name:'Episode',radio:{id:70},mainSong:{id:42}}]}
]);
assert.equal(privateDetail.podcast.isPrivate,true);
assert.equal(privateDetail.programs[0].mainSongId,'42');
for(const program of [null,{id:999,mainSong:{id:43}},{id:90},{id:90,mainSong:{id:0}}])assert.equal(featureError('podcastProgram',{id:'90'},[{code:200,program}]),'INVALID_RESPONSE');
const recentHistory=featureValue('recentSongs',{},[{code:200,data:{list:[{playTime:1700000000,data:{...alternateOrigin,id:1}},{playTime:1700000000123,data:song(2)},{playTime:0,data:song(3)}]}}]);assert.deepEqual(recentHistory.map(song=>song.playedAt),[1700000000000,1700000000123,null]);assert.equal(recentHistory[0].hasAlternateVersion,true);
const mixedHistory=featureValue('recentSongs',{limit:2},[{code:200,data:{list:[
 null,{data:{id:0}},{data:{...song(8),name:' '}},{data:song(1),playTime:1700000000},
 {data:{...song(2),ar:[null,{id:-1,name:'Cloud artist'}],al:{id:-1,name:'Cloud album'}}},
 {data:song(1),playTime:1700000000123},{data:song(3)},
]}}]);
assert.deepEqual(mixedHistory.map(record=>record.id),['1','2']);
assert.equal(mixedHistory[0].playedAt,1700000000123);
assert.deepEqual(mixedHistory[1].artists,['Cloud artist']);
assert.deepEqual(mixedHistory[1].artistIds,[]);
assert.equal(mixedHistory[1].albumId,'0');
const ranks=featureValue('userPlayRecords',{userId:'9',allTime:true},[{code:200,allData:[{song:song(1),playCount:'8',score:100},{song:song(2),score:75},{song:song(3),playCount:0,score:50},{song:song(4),playCount:-1,score:25}]}]);assert.deepEqual(ranks.map(record=>record.playCount),[8,null,0,null]);assert.deepEqual(ranks.map(record=>record.score),[100,75,50,25]);
assert.equal(featureValue('listeningStatsSummary',{},[{code:200,data:{totalDuration:48689}}]).totalSeconds,48689);for(const total of [null,-1,1.5,'9223372036854775808'])assert.equal(featureError('listeningStatsSummary',{},[{code:200,data:{totalDuration:total}}]),'INVALID_RESPONSE');
const years=featureValue('listeningStatsYears',{},[{code:200,data:{yearItems:[{year:2024,playDuration:7200,playNum:80},{year:2025,playDuration:3600,playNum:0}]}}]);assert.deepEqual(years.map(year=>year.year),[2025,2024]);assert.equal(years[1].totalSeconds,7200);assert.deepEqual(featureValue('listeningStatsYears',{},[{code:200,data:{}}]),[]);for(const yearItems of [null,{}])assert.equal(featureError('listeningStatsYears',{},[{code:200,data:{yearItems}}]),'INVALID_RESPONSE');
const statsBody={code:200,data:{startTime:1788192000000,endTime:1790697600000,listenTimeDistributionBlock:{playDuration:120,listenDays:1,durationDetails:[{period:'2026-09-30',duration:0},{period:'2026-09-29',duration:90,podcastDuration:20,audiobookDuration:10}],sections:[{type:'earlySleep',value:'1790635203000'},{type:'durationDiffPositive',value:'6533'},{type:'maxPlayUserLikeChannel',value:80},{type:'newServerMetric',value:42},{type:'lateSleep',value:null},{type:'maxPlayRcmdChannel',value:101}]}}};
const stats=featureValue('listeningStatsReport',{period:'Month',endTimeMs:1790697600000},[statsBody]);assert.deepEqual(stats.bins.map(bin=>bin.durationMinutes),[120,0]);assert.deepEqual(stats.sections.map(section=>section.value),[1790635203000,6533,80]);assert.equal(stats.isCurrent,false);
for(const rows of [[{period:'2026-09-29',duration:-1}],[{period:'2026-09-31',duration:120}],[{period:'2026-09-29',duration:120,podcastDuration:'invalid'}],[{period:'2026-09-29',duration:60},{period:'2026-09-29',duration:60}]])assert.equal(featureError('listeningStatsReport',{period:'Month'},[{...statsBody,data:{...statsBody.data,listenTimeDistributionBlock:{...statsBody.data.listenTimeDistributionBlock,durationDetails:rows}}}]),'INVALID_RESPONSE');
for(const data of [null,{}, {blocks:[]}])assert.deepEqual(featureValue('songWiki',{songId:'42'},[{code:200,data}],anonymous).memories,[]);for(const data of [[],{blocks:'invalid'}])assert.equal(featureError('songWiki',{songId:'42'},[{code:200,data}],anonymous),'INVALID_RESPONSE');
const pcSearch=drive('feature.invoke',{feature:'podcasts',action:'search',parameters:{query:'  HOYO 原神  ',limit:12}},[{code:200,result:{djRadios:[{id:1,name:'Server radio'},{id:2,name:'HOYO collection'}]}}]);assert.equal(JSON.parse(pcSearch.requests[0].body).s,'  HOYO 原神  ');assert.equal(JSON.parse(pcSearch.requests[0].body).type,1009);assert(pcSearch.requests[0].headers.Cookie.includes('os=pc'));assert.deepEqual(pcSearch.result.result.podcasts.map(podcast=>podcast.id),['1','2']);
for(const context of [webContext,mobileContext])for(const saved of [true,false]){const subscription=continuedCore('collection.save',{type:'playlist',id:'10',saved},request=>{const path=new URL(request.url).pathname;if(path.endsWith('/nuser/account/get'))return profile;if(path.endsWith('/playlist/detail'))return {code:200,playlist:playlist(10,8)};assert(path.endsWith(saved?'/playlist/subscribe':'/playlist/unsubscribe'));return {code:200};},context,effect=>{assert.equal(effect.type,'sdk.call');assert.equal(effect.parameters.name,'netease.securityHeaders');return security;});assert.equal(subscription.result,true);const wire=subscription.requests.at(-1),body=JSON.parse(wire.body);assert.equal(body.checkToken,'proof');assert.equal(wire.sdkConfig.mode,'eapi');if(context===webContext){assert.equal(body.header['X-antiCheatToken'],'header-proof');assert(wire.headers.Cookie.includes('X-antiCheatToken=header-proof'));assert.equal(wire.headers['X-antiCheatToken'],undefined);}else{assert.equal(body.header,'{}');assert.equal(wire.headers['X-antiCheatToken'],'header-proof');assert.equal(wire.headers['x-music-u'],'mobile-token');}}
for(const action of ['markPcQrScanned','authorizePcQrLogin','cancelPcQrLogin']){const qr=flow(action,{key:'pc-key',clientTraceId:''},request=>new URL(request.url).pathname.endsWith('/nuser/account/get')?{status:200,body:JSON.stringify(profile)}:{status:200,body:'{"code":200,"platform":"desktop"}'},()=>security,entropy);const wire=qr.requests.at(-1),body=JSON.parse(wire.body);assert.equal(body.type,{markPcQrScanned:'1',authorizePcQrLogin:'2',cancelPcQrLogin:'3'}[action]);assert.equal(body.checkToken,'proof');assert.equal(wire.headers['X-antiCheatToken'],'header-proof');assert.equal(body.clientTraceId,undefined);}
for(const action of ['markPcQrScanned','authorizePcQrLogin']){
 const blockedQr=flow(action,{key:'pc-key'},request=>new URL(request.url).pathname.endsWith('/nuser/account/get')?{status:200,body:JSON.stringify(profile)}:verificationResponse,
  effect=>{assert.equal(effect.parameters.name,'netease.securityHeaders');return security;},entropy);
 assert.deepEqual(blockedQr.result,{status:'failed',code:'VERIFICATION_REQUIRED'});
 assert.equal(blockedQr.requests.length,2);
 assert.equal(blockedQr.effects.length,1);
 assert(!JSON.stringify(blockedQr.storage).includes('unverified-session'));
}
for(const url of ['http://music.163.com/login/?codekey=key','https://music.163.com/st/platform/scanlogin?codekey=key','https://music.163.com:443/login?codekey=key','http://music.163.com:80/login?codekey=key'])assert.equal(featureValue('parsePcQr',{value:url},[],anonymous).key,'key');const qrDecoded=featureValue('parsePcQr',{value:' https://music.163.com/login?codekey=key%2Fpart+value&login_traceId=trace%2Fpart+value&chainId=analytics '},[],anonymous);assert.equal(qrDecoded.key,'key/part value');assert.equal(qrDecoded.clientTraceId,'trace/part value');assert.equal(featureValue('parsePcQr',{value:'https://music.163.com/login?codekey=key&chainId=analytics'},[],anonymous).clientTraceId,null);
for(const url of ['https://music.163.com.evil.invalid/login?codekey=key','https://user@music.163.com/login?codekey=key','https://music.163.com:8080/login?codekey=key','https://music.163.com/song?codekey=key','https://music.163.com/login?key=missing','https://music.163.com/login?codekey=%XX','https://music.163.com/login?codekey=key&broken=%XX','not a URL'])assert.equal(featureValue('parsePcQr',{value:url},[],anonymous),null);
const challenge={appId:'bound-app',installationId:'bound-installation',username:'13800000000',destination:'10690000',content:'private-upMsg',expiresAt:Date.now()+300000};const challengeContext={...clone(anonymous),storage:{ursAppId:'bound-app',ursInstallationId:'changed-installation',ursUpSmsChallenge:JSON.stringify(challenge)}};assert.equal(drive('feature.invoke',{feature:'login',action:'loginWithUpSms',parameters:{phone:'13800000000'}},[],challengeContext).result.error,'UNAVAILABLE');
const boundChallengeContext={...clone(challengeContext),storage:{...challengeContext.storage,ursInstallationId:'bound-installation'}};const rejectedChallengeStart=clone(plugin['feature.invoke']({feature:'login',action:'loginWithUpSms',parameters:{phone:'13800000000'}},clone(boundChallengeContext)));assert.equal(rejectedChallengeStart.request.sdk,'netease.urs');assert(new URL(rejectedChallengeStart.request.url).pathname.endsWith('/check'));const rejectedChallenge=clone(plugin.onResponse('feature.invoke',{status:200,body:'{"code":12025}'},rejectedChallengeStart.state,clone(boundChallengeContext)));assert.equal(rejectedChallenge.error,'AUTH_EXPIRED');assert.equal(rejectedChallenge.request,undefined);
const noSmsCredential=flow('requestMobileSmsCode',{phone:'13800000000'},request=>new URL(request.url).pathname.endsWith('/ini')?{status:200,body:'{"code":200,"data":{"appId":"bound-app"}}'}:{status:200,body:'{"code":200,"data":{}}'},()=>assert.fail('No credential proof available'),anonymous);assert.equal(noSmsCredential.result.status,'sent');assert.equal(noSmsCredential.storage.cookie,undefined);assert.equal(noSmsCredential.storage.ursLoginToken,undefined);
for(const [mode,wireMode]of [['default','DEFAULT'],['explore','EXPLORE'],['familiar','FAMILIAR'],['scene','SCENE_RCMD']]){const response=drive('feature.invoke',{feature:'discovery',action:'personalRadio',parameters:{mode,recentTrackIds:'["101","202"]',sceneCode:'FOCUS',cascadeMode:'state'}},[{code:200,data:[]}]);const body=JSON.parse(response.requests[0].body);assert.equal(body.mode,wireMode);assert.equal(body.unplaySongIds,'["101","202"]');assert.equal(body.entranceType,'newframework_daily_recommend_mix');assert.equal(body.openAidj,'false');if(mode==='scene'){assert.equal(body.subMode,'FOCUS');assert.equal(body.fmCascadeModeStr,'state');}else assert.equal(body.subMode,undefined);}
const semanticSimilar=drive('feature.invoke',{feature:'discovery',action:'personalRadio',parameters:{similar:true,seedTrackIds:'["42","7"]',recentTrackIds:'["9"]'}},[{code:200,data:[]}]);assert.equal(JSON.parse(semanticSimilar.requests[0].body).sourceIds,'["42","7"]');assert.equal(JSON.parse(semanticSimilar.requests[0].body).unplaySonIds,'["9"]');
const freshHome=drive('feed.home',{refresh:true},[{code:200,data:{blocks:[heroBlock],hasMore:false}}]);assert.equal(JSON.parse(freshHome.requests[0].body).refresh,'true');
const nullHome=value('feed.home',{},[{code:200,data:{blocks:[{positionCode:'OPTIONAL',dslData:null},heroBlock,{positionCode:'BANNER',dslData:{resources:[]}}],hasMore:false}}]);assert.equal(nullHome.sections.length,1);assert.equal(nullHome.sections[0].cards.length,heroResources.length);
let cappedCursor=null;for(let page=0;page<10;page++){const outcome=drive('feed.home',cappedCursor?{cursor:cappedCursor}:{},[{code:200,data:{blocks:[],hasMore:true,cursor:page+1,blockCodeOrderList:['MODULE_'+page]}}]);if(page===9)assert.equal(outcome.result.error,'INVALID_RESPONSE');else {assert.equal(outcome.result.result.hasMore,true);cappedCursor=outcome.result.result.nextCursor;}}
assert.deepEqual(pure('homeIdentifiers(\'["9223372036854775808",42]\')'),['42']);
// Square cards preserve the original Native captions, artwork processors, badges and order.
const overlayBase='https://p1.music.126.net/artwork.jpg?imageView=1&thumbnail=800y800&enlarge=1';
const overlayCaption='imageView=1&watermark&type=1&image=Y2FwdGlvbg==&dx=0&dy=0';
const overlayLogo='watermark&type=1&image=bG9nbw==&dx=0&dy=0';
const processedCover=overlayBase+'%7CimageView=1';
for(const divider of ['%7C','|'])assert.equal(pure('homeCoverWithoutOverlays('+JSON.stringify(overlayBase+divider+overlayCaption+divider+overlayLogo+divider+'imageView=1')+')'),processedCover);
assert.equal(pure('homeCoverWithoutOverlays('+JSON.stringify(overlayBase)+')'),overlayBase);assert.equal(pure('homeCoverWithoutOverlays("https://p1.music.126.net/a.jpg?watermark&type=1&image=label")'),'https://p1.music.126.net/a.jpg');
assert.equal(pure('artwork("http://p4.music.126.net/a.jpg")'),'https://p1.music.126.net/a.jpg');assert.equal(pure('artwork("https://p6.music.126.net/obj/badge.webp")'),'https://p6.music.126.net/obj/badge.webp');
const captionedResource=(id,title,coverText,tags)=>cardResource('playList',String(id),{title,singleLineTitle:'Ignored playlist single-line title',coverImg:overlayBase+'%7C'+overlayCaption+'%7C'+overlayLogo+'%7CimageView=1',resourceExtInfo:{coverText},resourceInteractInfo:{playCount:'12.3万'},tags});
const squareBlocks=[
 {positionCode:'PAGE_RECOMMEND_RADAR',dslData:{blockResource:{resources:[captionedResource(201,'私人雷达',['私人',' 雷达'],[]),captionedResource(202,'Only subtitle',null,[])]}}},
 {positionCode:'PAGE_RECOMMEND_MIXED_ARTIST_PLAYLIST',dslData:{blockResource:{title:'热门金曲',resources:[captionedResource(203,'Artist list',['Fallback','Caption'],['泠鸢','yousa']),captionedResource(204,'Fallback list',['Fallback','Caption'],[])]}}},
 {positionCode:'PAGE_RECOMMEND_COMBINATION',dslData:{blockResource:{title:'普通歌单',resources:[captionedResource(205,'Ordinary list',['First overlay','Second overlay'],[]),captionedResource(205,'Repeated server card',['First overlay','Second overlay'],[])]}}},
 {positionCode:'PAGE_RECOMMEND_MY_SHEET',dslData:{blockResource:{title:'我的歌单',resources:[captionedResource(206,'My list',[],[]),cardResource('add','999')]}}}
];
const squareHome=value('feed.home',{},[{code:200,data:{blocks:squareBlocks,hasMore:false}}]);const squareById=new Map(squareHome.sections.map(section=>[section.id,section]));
const p6Blocks=clone(squareBlocks);p6Blocks[0].dslData.blockResource.resources[0].coverImg='https://p6.music.126.net/public-home-fixture.jpg';const p6Home=value('feed.home',{},[{code:200,data:{blocks:p6Blocks,hasMore:false}}]).sections.find(section=>section.id==='PAGE_RECOMMEND_RADAR');for(const url of [p6Home.items[0].playlist.artworkUrl,p6Home.cards[0].artworkUrl]){assert.equal(new URL(url).hostname,'p6.music.126.net');assert(hasNetworkGrant(new URL(url).hostname));}
assert.equal(squareById.get('PAGE_RECOMMEND_RADAR').items[0].playlist.playCount,undefined);
const countedHomeBlocks=clone(squareBlocks);countedHomeBlocks[0].dslData.blockResource.resources[0].resourceInteractInfo.playCount=4500000000;assert.equal(value('feed.home',{},[{code:200,data:{blocks:countedHomeBlocks,hasMore:false}}]).sections.find(section=>section.id==='PAGE_RECOMMEND_RADAR').items[0].playlist.playCount,4500000000);
const radarCards=squareById.get('PAGE_RECOMMEND_RADAR').cards;assert.equal(squareById.get('PAGE_RECOMMEND_RADAR').title,'雷达歌单');assert.equal(radarCards[0].title,'私人 雷达');assert.equal(radarCards[0].subtitle,'私人雷达');assert.equal(radarCards[0].artworkUrl,processedCover);assert.equal(radarCards[0].detail,'12.3万');assert.deepEqual(radarCards[0].coverCaptions,[]);assert.equal(radarCards[0].titleMaxLines,1);assert.equal(radarCards[1].title,'');assert.equal(radarCards[1].subtitle,'Only subtitle');assert.equal(squareById.get('PAGE_RECOMMEND_RADAR').items[0].playlist.title,'私人雷达');assert.equal(squareById.get('PAGE_RECOMMEND_RADAR').items[0].playlist.artworkUrl,processedCover);
const artistCards=squareById.get('PAGE_RECOMMEND_MIXED_ARTIST_PLAYLIST').cards;assert.equal(artistCards[0].title,'Artist list');assert.equal(artistCards[0].subtitle,'泠鸢yousa');assert.equal(artistCards[1].subtitle,'Fallback Caption');assert.equal(artistCards[0].titleMaxLines,1);assert.deepEqual(artistCards[0].coverCaptions,[]);assert.equal(artistCards[0].artworkUrl,processedCover);
const ordinaryCards=squareById.get('PAGE_RECOMMEND_COMBINATION').cards;assert.deepEqual(ordinaryCards[0].coverCaptions,['First overlay','Second overlay']);assert.equal(ordinaryCards[0].title,'Ordinary list');assert.equal(ordinaryCards[0].subtitle,'');assert.equal(ordinaryCards[0].titleMaxLines,2);assert(ordinaryCards[0].artworkUrl.includes('watermark'));assert.equal(ordinaryCards.length,2);assert.notEqual(ordinaryCards[0].id,ordinaryCards[1].id);assert.equal(squareById.get('PAGE_RECOMMEND_COMBINATION').items.length,1);assert.equal(squareById.get('PAGE_RECOMMEND_MY_SHEET').cards.length,1);assert.equal(squareById.get('PAGE_RECOMMEND_MY_SHEET').cards[0].target.contentRef.contentId,'206');
const sameCaptionRule=value('feed.home',{},[{code:200,data:{blocks:[{positionCode:'PAGE_RECOMMEND_COMBINATION',dslData:{blockResource:{title:'精选热门金曲',resources:[captionedResource(207,'A title',['Fallback'],['Artist tag'])]}}}],hasMore:false}}]);assert.equal(sameCaptionRule.sections[0].cards[0].subtitle,'Artist tag');assert.equal(sameCaptionRule.sections[0].cards[0].titleMaxLines,1);
// Concurrent core effects keep separate private state and survive reverse resume order.
const concurrentContext=clone(mobileContext),corePending=[];
for(const parameters of [{type:'playlist',id:'11',saved:true},{type:'playlist',id:'22',saved:false}]){const first=drive('collection.save',parameters,[profile,{code:200,playlist:playlist(Number(parameters.id),8)}],concurrentContext).result;assert.equal(first.result.hostEffect.type,'sdk.call');corePending.push({parameters,envelope:first.result});concurrentContext.storage=clone(first.storage);}
assert.notEqual(corePending[0].envelope.continuation.key,corePending[1].envelope.continuation.key);assert.equal(Object.keys(concurrentContext.storage).filter(key=>key.startsWith('pending:core:collection.save:')).length,2);
for(const pending of corePending.toReversed()){const reference=pending.parameters.id,proof={checkToken:'body-'+reference,headerAntiCheatToken:'header-'+reference};let resumed=clone(plugin['collection.save']({type:'playlist',id:'999',saved:!pending.parameters.saved,$continuation:{state:pending.envelope.continuation,effect:{ok:true,result:proof},token:'owned-core-token'}},clone(concurrentContext)));assert.equal(resumed.error,undefined);assert(new URL(resumed.request.url).pathname.endsWith(pending.parameters.saved?'/playlist/subscribe':'/playlist/unsubscribe'));assert.equal(JSON.parse(resumed.request.body).id,reference);assert.equal(JSON.parse(resumed.request.body).checkToken,'body-'+reference);assert.equal(resumed.request.headers['X-antiCheatToken'],'header-'+reference);resumed=clone(plugin.onResponse('collection.save',{status:200,body:'{"code":200}'},resumed.state,clone(concurrentContext)));assert.equal(resumed.result,true);concurrentContext.storage=clone(resumed.storage);}
assert(!Object.keys(concurrentContext.storage).some(key=>key.startsWith('pending:core:collection.save:')));
// The same key isolation applies to two uploads waiting for the same picker action.
const uploadContext=clone(entropy),uploadPending=[];
for(const songName of ['Upload A','Upload B']){const first=clone(plugin['feature.invoke']({feature:'cloud',action:'uploadCloudSong',parameters:{song:songName}},clone(uploadContext)));assert.equal(first.result.hostEffect.type,'files.pick');uploadPending.push({songName,envelope:first.result});uploadContext.storage=clone(first.storage);}
assert.notEqual(uploadPending[0].envelope.continuation.key,uploadPending[1].envelope.continuation.key);
for(const [index,pending]of uploadPending.toReversed().entries()){const handle='owned-file-'+index,file={handle,fileName:'recording-'+index+'.mp3',size:10,md5:'a'.repeat(32)},parameters={feature:'cloud',action:'uploadCloudSong',parameters:{$continuation:{state:pending.envelope.continuation,effect:{ok:true,result:file},token:'owned-upload-token'}}};let result=clone(plugin['feature.invoke'](parameters,clone(uploadContext)));assert.equal(result.state.file.song,pending.songName);assert.equal(result.state.file.handle,handle);for(let step=0;result.request;step++){const path=new URL(result.request.url).pathname,body=path.endsWith('/upload/check')?{code:200,needUpload:false,songId:400+index}:path.endsWith('/nos/token/alloc')?{code:200,result:{resourceId:'resource-'+index}}:path.endsWith('/upload/cloud/info/v2')?{code:200,songId:400+index}:{code:200};if(path.endsWith('/upload/cloud/info/v2'))assert.equal(JSON.parse(result.request.body).song,pending.songName);result=clone(plugin.onResponse('feature.invoke',{status:200,body:JSON.stringify(body)},result.state,clone(uploadContext)));assert.equal(result.error,undefined);assert(step<4);}assert.equal(result.result.status,'completed');assert.equal(result.result.songId,String(400+index));uploadContext.storage=clone(result.storage);}
assert(!Object.keys(uploadContext.storage).some(key=>key.startsWith('pending:cloud:uploadCloudSong:')));
const malformedPlan=clone(plugin['collection.save']({type:'playlist',id:'11',saved:true,$continuation:{state:{key:corePending[0].envelope.continuation.key+'x',nonce:corePending[0].envelope.continuation.nonce},effect:{ok:true,result:security}}},clone(concurrentContext)));assert.equal(malformedPlan.error,'INVALID_RESPONSE');
const capacityContext=clone(entropy);for(let index=0;index<16;index++){const pending=clone(plugin['feature.invoke']({feature:'login',action:'webLogin',parameters:{}},clone(capacityContext)));assert.equal(pending.error,undefined);capacityContext.storage=clone(pending.storage);}const activeKeys=Object.keys(capacityContext.storage).filter(key=>key.startsWith('pending:'));assert.equal(activeKeys.length,16);const deniedPlan=clone(plugin['feature.invoke']({feature:'login',action:'webLogin',parameters:{}},clone(capacityContext)));assert.equal(deniedPlan.error,'UNAVAILABLE');assert.deepEqual(Object.keys(capacityContext.storage).filter(key=>key.startsWith('pending:')),activeKeys);const expired=JSON.parse(capacityContext.storage[activeKeys[0]]);expired.expiresAt=0;capacityContext.storage[activeKeys[0]]=JSON.stringify(expired);const reclaimed=clone(plugin['feature.invoke']({feature:'login',action:'webLogin',parameters:{}},clone(capacityContext)));assert.equal(reclaimed.error,undefined);assert.equal(Object.keys(reclaimed.storage).filter(key=>key.startsWith('pending:')).length,16);assert.equal(reclaimed.storage[activeKeys[0]],undefined);assert(activeKeys.slice(1).every(key=>reclaimed.storage[key]===capacityContext.storage[key]));
const replayedCore=clone(plugin['collection.save']({...corePending[0].parameters,$continuation:{state:corePending[0].envelope.continuation,effect:{ok:true,result:security},token:'replayed-token'}},clone(concurrentContext)));assert.equal(replayedCore.error,'INVALID_RESPONSE');assert.equal(replayedCore.request,undefined);
// Follow status is tri-state until a matching artist response supplies an explicit boolean.
for(const followed of [true,false]){const explicit=drive('collection.saved',{type:'artist',id:'42'},[profile,{code:200,artist:{id:42,followed}}]);assert.equal(explicit.result.result,followed);assert.equal(explicit.requests.length,2);assert.equal(new URL(explicit.requests[1].url).pathname,'/api/v1/artist/42');assert.equal(explicit.requests[1].errorResponse,true);assert.deepEqual(JSON.parse(explicit.requests[1].body),{limit:50,offset:0,total:true});}
for(const firstArtist of [undefined,null,{id:42},{id:42,followed:null},{id:41,followed:true},{id:42,followed:'false'}])for(const followed of [true,false]){const fallback=drive('collection.saved',{type:'artist',id:'42'},[profile,{code:200,artist:firstArtist},{code:200,artist:{id:42,followed}}]);assert.equal(fallback.result.result,followed);assert.equal(fallback.requests.length,3);assert.equal(new URL(fallback.requests[2].url).pathname,'/api/artist/albums/42');assert.deepEqual(JSON.parse(fallback.requests[2].body),{limit:50,offset:0,total:true});}
for(const [firstArtist,secondArtist]of [[{id:41,followed:true},{id:43,followed:false}],[{id:42},{id:43,followed:true}],[{id:42,followed:null},{id:42,followed:null}],[null,null]])assert.equal(drive('collection.saved',{type:'artist',id:'42'},[profile,{code:200,artist:firstArtist},{code:200,artist:secondArtist}]).result.error,'INVALID_RESPONSE');
assert.equal(value('collection.saved',{type:'artist',id:'42'},[profile,{code:500},{code:200,artist:{id:42,followed:true}}]),true);assert.equal(drive('collection.saved',{type:'artist',id:'42'},[profile,{code:500},{code:500}]).result.error,'UNAVAILABLE');
let networkFallback=clone(plugin['collection.saved']({type:'artist',id:'42'},clone(signed)));networkFallback=clone(plugin.onResponse('collection.saved',{status:200,body:JSON.stringify(profile)},networkFallback.state,clone(signed)));networkFallback=clone(plugin.onResponse('collection.saved',{status:0,body:'',error:'NETWORK'},networkFallback.state,clone(signed)));assert.equal(new URL(networkFallback.request.url).pathname,'/api/artist/albums/42');networkFallback=clone(plugin.onResponse('collection.saved',{status:200,body:'{"code":200,"artist":{"id":42,"followed":false}}'},networkFallback.state,clone(signed)));assert.equal(networkFallback.result,false);
for(const subscribed of [true,false]){assert.equal(value('collection.saved',{type:'playlist',id:'10'},[profile,{code:200,playlist:{...playlist(),subscribed}}]),subscribed);assert.equal(value('collection.saved',{type:'album',id:'9'},[profile,{code:200,isSub:subscribed,subscribed:!subscribed}]),subscribed);}
for(const body of [{code:200},{code:200,playlist:null},{code:200,playlist:{...playlist(),subscribed:null}},{code:200,playlist:{...playlist(11),subscribed:true}},{code:200,playlist:playlist()}])assert.equal(drive('collection.saved',{type:'playlist',id:'10'},[profile,body]).result.error,'INVALID_RESPONSE');for(const body of [{code:200},{code:200,isSub:null},{code:200,isSub:'false',subscribed:true}])assert.equal(drive('collection.saved',{type:'album',id:'9'},[profile,body]).result.error,'INVALID_RESPONSE');
for(const specialType of [0,5])assert.equal(drive('collection.save',{type:'playlist',id:'10',saved:true},[profile,{code:200,playlist:playlist(10,7,specialType)}]).result.error,'UNSUPPORTED');for(const value of [playlist(11,8),{...playlist(10,8),creator:null}])assert.equal(drive('collection.save',{type:'playlist',id:'10',saved:true},[profile,{code:200,playlist:value}]).result.error,'INVALID_RESPONSE');
// URS resilience: fallback host, 12056 /comp/v1/qy query, 12025 captcha reset, 12022 up-SMS rejection, and sanitized login rejections.
{
 let qyCalls=0,sendCalls=0;
 const puzzleFallback=flow('requestMobileSmsCode',{phone:'13800000000',countryCode:'86'},request=>{
  const url=new URL(request.url),body=JSON.parse(request.body);
  assert.equal(request.errorResponse,true);
  if(url.pathname.endsWith('/ini')){
   if(url.host==='sdk.reg.163.com')return {status:0,body:'',error:'NETWORK'};
   assert.equal(url.host,'sdk2.reg.163.com');
   return {status:200,body:'{"code":200,"data":{"appId":"fallback-app"}}'};
  }
  if(url.pathname.endsWith('/send')){
   assert.equal(url.host,'sdk2.reg.163.com');
   if(++sendCalls===1)return {status:200,body:'{"code":12056,"data":{"sid":"puzzle-sid"}}'};
   assert.equal(body.parameters.compId,'puzzle-sid');
   assert.equal(body.parameters.compQues,'q1');
   assert.equal(JSON.parse(body.parameters.compAns).n,7);
   return {status:200,body:'{"code":200,"data":{}}'};
  }
  if(url.pathname.endsWith('/comp/v1/qy')){
   qyCalls++;
   assert.equal(url.host,'sdk2.reg.163.com');
   assert.equal(body.parameters.compId,'puzzle-sid');
   return {status:200,body:'{"code":200,"data":{"compQues":[{"sid":"puzzle-sid","hashFunc":"SEQ_HASHCASH","args":{"puzzle":"q1","target":"ff"}}]}}'};
  }
  assert.fail('Unexpected URS path '+url.pathname);
 },effect=>{
  assert.equal(effect.type,'sdk.call');
  assert.equal(effect.parameters.name,'netease.ursPuzzle');
  return {id:'puzzle-sid',question:'q1',values:{pow:'00',n:7,runTimes:9,spendTime:5}};
 },anonymous);
 assert.equal(qyCalls,1);assert.equal(sendCalls,2);assert.equal(puzzleFallback.result.status,'sent');
}
{
 let sends=0,inits=0;
 const reinitCaptcha=flow('requestMobileSmsCode',{phone:'13800000000'},request=>{
  const path=new URL(request.url).pathname,body=JSON.parse(request.body);
  if(path.endsWith('/ini'))return {status:200,body:JSON.stringify({code:200,data:{appId:'reinit-app-'+(++inits)}})};
  if(path.endsWith('/send')){
   sends++;
   if(sends===1)return {status:200,body:'{"code":12010,"data":{"captchaType":"1"}}'};
   if(sends===2){assert.equal(body.body.cp,'stale-captcha');return {status:200,body:'{"code":12025,"data":{}}'};}
   assert.equal(body.parameters.appId,'reinit-app-1');
   assert.equal(body.body.cp,undefined);
   return {status:200,body:'{"code":200,"data":{}}'};
  }
  assert.fail('Unexpected path '+path);
 },effect=>{
  assert.equal(effect.parameters.name,'netease.ursCaptcha');
  return 'stale-captcha';
 },{...clone(anonymous),storage:{ursAppId:'expired-app',ursInstallationId:'inst-1'}});
 assert.equal(inits,1);assert.equal(sends,3);assert.equal(reinitCaptcha.result.status,'sent');
}
{
 const upSmsNotReceived=flow('requestMobileSmsCode',{phone:'13800000000'},request=>{
  const path=new URL(request.url).pathname;
  if(path.endsWith('/ini'))return {status:200,body:'{"code":200,"data":{"appId":"up-app"}}'};
  if(path.endsWith('/send'))return {status:200,body:'{"code":12020,"data":{"upCode":"10690163331","upMessage":"手机登录"}}'};
  if(path.endsWith('/check'))return {status:200,body:'{"code":12022,"msg":"系统暂未收到您发送的短信"}'};
  assert.fail('Unexpected path '+path);
 },effect=>{
  assert.equal(effect.type,'sms.compose');
  return {status:'sent'};
 },entropy);
 assert.deepEqual(upSmsNotReceived.result,{status:'rejected',message:'系统暂未收到您发送的短信'});
 assert(!Object.keys(upSmsNotReceived.storage).some(key=>key.startsWith('pending:')));
}
{
 const ursRejectedStart=clone(plugin['feature.invoke']({feature:'login',action:'requestMobileSmsCode',parameters:{phone:'13800000000'}},{...clone(anonymous),storage:{ursAppId:'app-1',ursInstallationId:'inst-1'}}));
 const ursRejectedOut=clone(plugin.onResponse('feature.invoke',{status:200,body:'{"code":12013,"msg":"操作过于频繁\\u0000请稍后再试"}'},ursRejectedStart.state,{...clone(anonymous),storage:{ursAppId:'app-1',ursInstallationId:'inst-1'}}));
 assert.deepEqual(ursRejectedOut.result,{status:'rejected',message:'操作过于频繁 请稍后再试'});
 assert.deepEqual(ursRejectedOut.diagnostic,{reason:'api-error',apiCode:12013});
 let contSends=0;
 const multiHop=flow('requestMobileSmsCode',{phone:'13800000000'},request=>{
  const url=new URL(request.url);
  if(url.pathname.endsWith('/ini'))return url.host==='sdk.reg.163.com'?{status:503,body:'<html>503</html>'}:{status:200,body:'{"code":200,"data":{"appId":"cont-app"}}'};
  if(url.pathname.endsWith('/send'))return ++contSends===1?{status:200,body:'{"code":12025,"data":{}}'}:contSends===2?{status:200,body:'{"code":12056,"data":{}}'}:{status:200,body:'{"code":200,"data":{}}'};
  if(url.pathname.endsWith('/comp/v1/qy'))return {status:200,body:'{"code":200,"data":{"compQues":[{"sid":"s","hashFunc":"SEQ_HASHCASH","args":{"puzzle":"p","target":"ff"}}]}}'};
  assert.fail('Unexpected '+url.href);
 },effect=>{
  assert.equal(effect.parameters.name,'netease.ursPuzzle');
  return {id:'s',question:'p',values:{pow:'00',n:1,runTimes:1,spendTime:1}};
 },anonymous);
 assert(multiHop.effects.some(effect=>effect.type==='source.continue'));assert.equal(multiHop.result.status,'sent');
 const reuseRejected=clone(plugin.onResponse('feature.invoke',{
  status:200,body:'{"code":8860,"message":"请确认是否本人账号"}',setCookies:['MUSIC_U=denied-reuse; Path=/'],
 },incomingSmsFinal.state,incomingSmsPendingContext));
 assert.deepEqual(reuseRejected.result,{status:'rejected',message:'请确认是否本人账号'});
 assert.deepEqual(reuseRejected.diagnostic,{reason:'api-error',apiCode:8860});
 assert.equal(reuseRejected.storage,undefined);
 // 8860 with MUSIC_TU triggers secondary phone reuse confirmation and commits only after explicit confirm.
 const reuseInfoReq=clone(plugin.onResponse('feature.invoke',{
  status:200,body:'{"code":8860,"message":"请确认是否本人账号"}',
  setCookies:['MUSIC_TU=tu-challenge-1; Path=/','__csrf=tu-csrf-1; Path=/','MUSIC_U=unconfirmed-ignored; Path=/'],
 },incomingSmsFinal.state,incomingSmsPendingContext));
 assert(reuseInfoReq.request.url.endsWith('/eapi/login/cellphone/twice/used/user/get'));
 assert.equal(reuseInfoReq.request.headers['x-music-tu'],'tu-challenge-1');
 assert(reuseInfoReq.request.headers.Cookie.includes('MUSIC_TU=tu-challenge-1'));
 assert(!reuseInfoReq.request.headers.Cookie.includes('MUSIC_U='));
 const reuseReady=clone(plugin.onResponse('feature.invoke',{
  status:200,body:JSON.stringify({code:200,data:{nickName:'回收号昵称\u0000',avatarImgUrl:'http://p1.music.126.net/a.jpg',createTime:1700000000000}}),
 },reuseInfoReq.state,incomingSmsPendingContext));
 assert.equal(reuseReady.result.status,'phone_reuse_confirmation');
 assert.equal(reuseReady.result.nickname,'回收号昵称');
 assert.equal(reuseReady.result.avatarUrl,'https://p1.music.126.net/a.jpg');
 const reuseBadAvatar=clone(plugin.onResponse('feature.invoke',{
  status:200,body:JSON.stringify({code:200,data:{nickName:'回收号昵称',avatarImgUrl:'https://p1.music.126.net/a\nb.jpg',createTime:1700000000000}}),
 },reuseInfoReq.state,incomingSmsPendingContext));
 assert.equal(reuseBadAvatar.result.status,'phone_reuse_confirmation');
 assert.equal(reuseBadAvatar.result.avatarUrl,null);
 assert.equal(reuseReady.result.createTime,1700000000000);
 assert.equal(reuseReady.result.message,'请确认是否本人账号');
 assert.equal(reuseReady.storage.cookie,'MUSIC_U=previous-session');
 assert.equal(reuseReady.storage.ursLoginToken,undefined);
 assert(reuseReady.storage.pendingPhoneReuse);
 const reuseContext={...clone(incomingSmsPendingContext),storage:clone(reuseReady.storage)};
 const reuseCancel=clone(plugin['feature.invoke']({feature:'login',action:'cancelPhoneReuseLogin',parameters:{challengeId:reuseReady.result.challengeId}},reuseContext));
 assert.equal(reuseCancel.result,true);
 assert.equal(reuseCancel.storage.cookie,'MUSIC_U=previous-session');
 assert.equal(reuseCancel.storage.pendingPhoneReuse,undefined);
 const reuseConfirmReq=clone(plugin['feature.invoke']({feature:'login',action:'confirmPhoneReuseLogin',parameters:{challengeId:reuseReady.result.challengeId}},reuseContext));
 assert(reuseConfirmReq.request.url.endsWith('/eapi/login/cellphone/twice/used/confirm'));
 assert.equal(reuseConfirmReq.request.headers['x-music-tu'],'tu-challenge-1');
 assert(reuseConfirmReq.request.headers.Cookie.includes('MUSIC_TU=tu-challenge-1'));
 assert(!reuseConfirmReq.request.headers.Cookie.includes('MUSIC_U='));
 const reuseConfirmed=clone(plugin.onResponse('feature.invoke',{
  status:200,
  setCookies:['MUSIC_U=confirmed-reuse-session; Path=/','__csrf=confirmed-csrf; Path=/'],
  headers:{'x-refresh-token':'refresh-reuse'},
  body:JSON.stringify({code:200,account:{id:886001},profile:{userId:886001,nickname:'回收号昵称',avatarUrl:'https://p1.music.126.net/a.jpg'}}),
 },reuseConfirmReq.state,reuseContext));
 assert.equal(reuseConfirmed.result.authenticated,true);
 assert(reuseConfirmed.storage.cookie.includes('MUSIC_U=confirmed-reuse-session'));
 assert.equal(reuseConfirmed.storage.sessionType,'Mobile');
 assert.equal(reuseConfirmed.storage.pendingPhoneReuse,undefined);
}
for(const operation of manifest.capabilities)assert.equal(typeof plugin[operation],'function',operation);
console.log('NetEase source offline contract tests passed.');
