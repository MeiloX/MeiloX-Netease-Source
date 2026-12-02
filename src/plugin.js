const CORE=['links.resolve','catalog.search','catalog.track','catalog.tracks','album.get','album.tracks','artist.get','artist.tracks','artist.albums','playlist.get','playlist.tracks','feed.home','feed.discover','account.get','library.likedTracks','library.createdPlaylists','library.savedPlaylists','library.savedAlbums','library.followedArtists','track.liked','track.like','collection.saved','collection.save','playlist.create','playlist.update','playlist.delete','playlist.addTracks','playlist.removeTracks','playlist.reorderTracks','playback.resolve','playback.qualities'];
function guard(fn,cleanup){
 try{return fn();}catch(error){
  const code=error?.sourceCode||'INVALID_RESPONSE',storage=cleanup?.();
  return withDiagnostic(storage?{result:{status:'failed',code},storage}:{error:code},error);
 }
}
function failedFeatureResumeStorage(params,context){
 const frame=params?.parameters?.$continuation?.state;
 if(typeof frame?.key!=='string')return null;
 let feature;
 try{feature=featureParams(params);}catch(_){return null;}
 return failedFeaturePlanStorage(context,feature,frame.nonce,frame.key);
}
const plugin={
 onResponse(operation,response,state,context){
  if(state?.step==='accountMembership')return guard(()=>respondAccountMembership(response,state,context));
  if(operation==='feature.invoke'){
   return guard(()=>respondFeature(response,state,context),()=>failedFeaturePlanStorage(context,state?.params,state?.nonce));
  }
  return guard(()=>respondCore(operation,response,state,context));
 }
};
for(const operation of CORE)plugin[operation]=(params,context)=>guard(()=>startCore(operation,params,context));
plugin['feature.invoke']=(params,context)=>guard(()=>startFeature(params,context),()=>failedFeatureResumeStorage(params,context));
globalThis.sourcePlugin=plugin;
