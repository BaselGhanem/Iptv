(() => {
 "use strict";
 if(location.protocol!=="https:"&&location.protocol!=="http:")return;
 const ua=navigator.userAgent||"",platform=navigator.userAgentData?.platform||navigator.platform||"";
 if(/web[o0]s|netcast|smart[- ]?tv|tizen|hbbtv|android|iphone|ipad|mobile/i.test(ua))return;
 if(/mac/i.test(platform)&&navigator.maxTouchPoints>1)return;
 if(/windows|macintosh|x11|cros/i.test(ua)||/win32|win64|windows|mac|linux/i.test(platform)){
  location.replace(new URL("./download/",location.href).href);
 }
})();
