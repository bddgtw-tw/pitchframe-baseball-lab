// What the fingers and the ball do round release. Nothing of this is in the recordings, which have one marker on the hand
// and no ball: it shows how a four-seam fastball leaves the hand. Wrist and palm stay as measured.
import * as T from './three.js'
export const GRIP=new T.Vector3(.012,.15,.057),TIP=new T.Vector3(.012,.182,.068) // ball centre from the right wrist, in the hand's frame
const ROLL=.012,SNAP=.018,REST=.1 // seconds: rolling up the fingers, following through, back to a loose hand
const {clamp,smoothstep}=T.MathUtils
// The two finger poses the hand is between at `t` seconds after release, and how far on it is.
export function fingers(t){
 if(t<=0)return ['grip','tip',clamp(1+t/ROLL,0,1)**2]
 if(t<SNAP)return ['tip','snap',Math.sin(t/SNAP*Math.PI/2)]
 return ['snap','hand',smoothstep(t,SNAP,REST)]
}
export const place=(t,right)=>{const k=fingers(Math.min(t,0))[2],p=GRIP.clone().lerp(TIP,k);p.z+=.016*k*(1-k);if(!right)p.x*=-1;return p}
// Backspin. The ball rolls off the fingers without slipping and keeps the turning speed it has then: about 25 turns a
// second, slower than a real fastball. An example, never shown as a number.
const TURN=GRIP.distanceTo(TIP)/.0366,SPEED=2*TURN/ROLL,X=new T.Vector3(-1,0,0)
// Four seams: the ball turns about the axis that brings four seams round, with one of them under the finger pads.
const PAD=-.25,c=Math.cos(PAD),s=Math.sin(PAD),SEAMS=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0,c,s),new T.Vector3(0,-s,c),new T.Vector3(1,0,0)))
export const spin=t=>new T.Quaternion().setFromAxisAngle(X,t<=0?TURN*fingers(t)[2]:TURN+SPEED*t).multiply(SEAMS) // in the hand's frame
