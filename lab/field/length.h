// Simultaneous Newton correction of the axial constraints J dx = -error.
// For a single unbranched hair with fixed or free ends, J W J^T is
// tridiagonal. W is one for a mobile point and zero at attachments.
// A small diagonal regularizer prevents singularity in straight spans
// between pins. Use the freed accumulation buffer as per-edge workspace.
static int axial(Hair r){
 double worst=0;
 const double epsilon=1.e-5;
 Vec left=v(0,0,0);
 double diagonal=1,prior=0;
 for(int i=r.start;i<r.end;i++){
  Vec a=read(pos[i]),b=read(pos[i+1]),d=sub(b,a);
  double length=norm(d); Vec t=length>EPS?mul(d,1/length):unit(sub(read(orig[i+1]),read(orig[i])));
  double below=-dot(left,t),rhs=length-len[i];
  worst=mx(worst,__builtin_fabs(rhs)/mx(.001,len[i]));
  double f=below/diagonal;
  diagonal=(i>r.start)+(i+1<r.end||r.free)+epsilon-below*f;
  prior=rhs-f*prior;
  delta[i]=(Four){diagonal,prior,below,0};
  left=t;
 }
 if(worst<.0002)return 0;
 double next=0;
 Vec shift=v(0,0,0);
 for(int i=r.end-1;i>=r.start;i--){
  double k=(delta[i].y-next)/delta[i].x;
  Vec d=sub(read(pos[i+1]),read(pos[i]));
  if(sq(d)<EPS*EPS)d=sub(read(orig[i+1]),read(orig[i]));
  Vec q=mul(unit(d),k);
  next=k*delta[i].z;
  if(i+1<r.end||r.free){
    Vec x=read(pos[i+1]),change=limited(sub(shift,q),.025);
    pos[i+1]=pack(madd(x,change,1));
    double gap=wall(i+1);Four f=plane[i+1];
    if(gap<0)pos[i+1]=pack(madd(read(pos[i+1]),v(f.x,f.y,f.z),mn(.03,-gap)));
  }
  shift=q;
 }
 return 1;
}
