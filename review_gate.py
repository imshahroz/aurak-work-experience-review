"""Shared-password gate for the online team review.
Everything except /healthz asks for HTTP Basic credentials. The password comes only from the REVIEW_PASSWORD
environment variable, so it is never written in the code or the package. With no password set the site refuses to
serve anything, so a missing setting can never leave the review open.

To run the review with no password at all, set REVIEW_OPEN to yes (or 1, true, on). That has to be asked for
explicitly: an empty or missing REVIEW_PASSWORD still closes the site, so nobody can open it by deleting a setting.
When the site is open, anyone holding the link can read it, so use it only for a prototype with invented data."""
import base64,hmac,os
HEALTH=b'/healthz'
OPEN_VALUES={'1','yes','true','on'}
class ReviewGate:
    def __init__(self,app,password=None,open_access=None):
        self.app=app;self.password=(password if password is not None else os.environ.get('REVIEW_PASSWORD',''))
        self.open=bool(open_access) if open_access is not None else os.environ.get('REVIEW_OPEN','').strip().lower() in OPEN_VALUES
    async def __call__(self,scope,receive,send):
        if scope['type']=='lifespan':return await self.app(scope,receive,send)
        path=scope.get('raw_path') or scope['path'].encode()
        if scope['type']=='http' and path==HEALTH:
            await send({'type':'http.response.start','status':200,'headers':[(b'content-type',b'text/plain')]});await send({'type':'http.response.body','body':b'ok'});return
        if scope['type']=='http' and path==b'/review-info':
            if self._ok(scope):
                body=b'{"review":true}';await send({'type':'http.response.start','status':200,'headers':[(b'content-type',b'application/json'),(b'cache-control',b'no-store')]});await send({'type':'http.response.body','body':body});return
        if self._ok(scope):return await self.app(scope,receive,send)
        if scope['type']=='websocket':
            await send({'type':'websocket.close','code':1008});return
        msg=b'Review password required.' if self.password else b'This review site is not configured. Set REVIEW_PASSWORD.'
        await send({'type':'http.response.start','status':401,'headers':[(b'www-authenticate',b'Basic realm="AURAK Internship System review prototype", charset="UTF-8"'),(b'content-type',b'text/plain'),(b'cache-control',b'no-store')]})
        await send({'type':'http.response.body','body':msg})
    def _ok(self,scope):
        if self.open:return True
        if not self.password:return False
        for k,v in scope.get('headers',[]):
            if k==b'authorization' and v[:6].lower()==b'basic ':
                try:given=base64.b64decode(v[6:]).decode('utf-8').partition(':')[2]
                except Exception:return False
                return hmac.compare_digest(given.encode(),self.password.encode())
        return False
