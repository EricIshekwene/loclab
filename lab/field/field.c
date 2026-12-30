/* Global exposed-fibre experiment, lengths in mm. All material vertices and
   segments participate. No quotas per bin. No constraint treats a loc's part
   boundary as a physical wall. Taper geometry shared with the crown lab. */
typedef unsigned int U;
typedef unsigned long long U64;
#define API __attribute__((visibility("default")))
#define INL static inline
#define EPS 1e-20
typedef struct {double x,y,z;} Vec;
typedef struct {float x,y,z;} V3;
typedef struct {float x,y,z,w;} Four;
typedef struct {int start,end,section,free; float total,press;} Hair;
typedef struct {int id,next;} Link;
typedef struct {int a,b;float gap,s,t,slip;} Hit;
#define v(a,b,c) ((Vec){a,b,c})
INL Vec read(V3 a){return v(a.x,a.y,a.z);}
INL V3 pack(Vec a){return (V3){a.x,a.y,a.z};}
INL double mn(double a,double b){return a<b?a:b;}
INL double mx(double a,double b){return a>b?a:b;}
INL double satu(double a){return mn(1,mx(0,a));}
INL double root(double a){return __builtin_sqrt(a);}
INL Vec sub(Vec a,Vec b){return v(a.x-b.x,a.y-b.y,a.z-b.z);}
INL Vec madd(Vec a,Vec b,double t){return v(a.x+t*b.x,a.y+t*b.y,a.z+t*b.z);}
INL Vec mul(Vec a,double t){return v(t*a.x,t*a.y,t*a.z);}
INL Vec cross(Vec a,Vec b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
INL double dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
INL double sq(Vec a){return dot(a,a);}
INL double norm(Vec a){return root(sq(a));}
INL Vec limited(Vec a,double cap){return sq(a)>cap*cap?mul(a,cap/norm(a)):a;}
INL Vec unit(Vec a){return mul(a,1/mx(norm(a),EPS));}
static V3 *pos,*orig,*last;
static float *radius,*len,*arc;
static Four *delta,*plane;
static int *owner;
static Hair *hair;
static int M,H;
static double obs[40];

/* See compile.py for the same code specialized to our compact storage. */
#include "taper.h"

extern unsigned char __heap_base;
static U top,base,hitbase,nh;
static int failed;
static U alloc(U64 n){
 U64 upper=(U64)top+n+15; if(upper>4070000000ull){failed=1;return 0;}
 U addr=top; top=(U)(upper&~15ull);
 U pages=(top+65535)>>16,have=__builtin_wasm_memory_size(0);
 if(pages>have&&__builtin_wasm_memory_grow(0,pages-have)==(U)-1){failed=1;return 0;}
 return addr;
}
#define SPACE(t,n) ((t*)alloc((U64)(n)*sizeof(t)))
#define ZERO(arr,n) for(int zzz=0;zzz<(n);zzz++)arr[zzz]=0
API int setup(int n,int h){
 failed=0;M=n;H=h;top=((U)&__heap_base+15)&~15u;
 orig=SPACE(V3,M);pos=SPACE(V3,M);last=SPACE(V3,M);radius=SPACE(float,M);
 len=SPACE(float,M);arc=SPACE(float,M);owner=SPACE(int,M);hair=SPACE(Hair,H);
 plane=SPACE(Four,M);delta=SPACE(Four,M);base=top;
 return failed;
}
API U addr(int k){
 switch(k){case 0:return (U)orig;case 1:return (U)radius;case 2:return (U)hair;case 3:return (U)plane;
 case 4:return (U)pos;case 5:return (U)obs;case 6:return hitbase;default:return top;}
}
API int reset(){
 int n=0;
 for(int h=0;h<H;h++){
  Hair *r=hair+h;double a=0;
  if(r->start!=n||r->end<r->start+1||r->end>=M)return 2;
  for(int i=r->start;i<=r->end;i++){
   owner[i]=h;last[i]=pos[i]=orig[i];arc[i]=a;
   if(!__builtin_isfinite(sq(read(pos[i])))||!(radius[i]>=0&&radius[i]<.15))return 3;
   len[i]=i<r->end?norm(sub(read(pos[i]),read(orig[i+1]))):0;
   a+=len[i];n++;
  }
  // A pore immediately after shedding has no material. Require every
  // width to agree with that state, and never solve phantom contacts.
  for(int i=r->start;i<=r->end;i++)if((a>0)!=(radius[i]>0))return 3;
  r->total=a;if(!__builtin_isfinite(r->total))return 3;
 }
 return n!=M?4:0;
}
INL int movable(int i){Hair *r=hair+owner[i];return r->total>0&&i!=r->start&&(r->free||i!=r->end);}
INL void sum(int i,Vec d,double w){
 if(w==0)return;
 Four *q=delta+i;q->x+=d.x*w;q->y+=d.y*w;q->z+=d.z*w;q->w+=w*w;
}
static int writeHit(int a,int b,float gap,float s,float t,float slip){
 if(!alloc(sizeof(Hit)))return 1;
 // Aligned records occupy 32 bytes.
 *(Hit*)(hitbase+32*nh++)=(Hit){a,b,gap,s,t,slip};return 0;
}
static double friction;
static int solve,store;
INL void test(int i,int j,double bound){
 int h=owner[i],g=owner[j];
 if(h==g){
  int l=i<j?i:j,r=i<j?j:i;
  if(r-l<2||arc[r]-arc[l+1]<=bound)return;
 }
 // Pinned endpoints can overlap even when the closest witness lies
 // elsewhere along the tapered segment. Test each fixed pair once.
 if(!solve&&(i==hair[h].start||(i+1==hair[h].end&&!hair[h].free))&&
    (j==hair[g].start||(j+1==hair[g].end&&!hair[g].free))){
  for(int a=i;a<=i+1;a++)if(!movable(a))for(int b=j;b<=j+1;b++)if(!movable(b)){
   double deficit=radius[a]+radius[b]-norm(sub(read(pos[a]),read(pos[b])));
   if(deficit>0){obs[22]++;obs[23]=mx(obs[23],deficit);
    if(a==hair[h].start&&b==hair[g].start)obs[24]++;}
  }
 }
 double s,t;Vec d;
 if(closest(i,j,&s,&t,&d)>bound*bound)return;
 double gap=tapered(i,j,&s,&t,&d);
 if(gap>.001)return;
 Vec n=unit(d);
 if(sq(n)<.5){
  n=unit(cross(sub(read(pos[i+1]),read(pos[i])),sub(read(pos[j+1]),read(pos[j]))));
  if(sq(n)<.5)n=v(0,1,0);
 }
 Vec a=read(last[i]),b=read(last[j]);
 Vec dv=sub(d,sub(madd(a,sub(read(last[i+1]),a),s),madd(b,sub(read(last[j+1]),b),t)));
 Vec slip=madd(dv,n,-dot(dv,n));
 const int other=hair[h].section!=hair[g].section;
 obs[0]++;obs[1]+=other;obs[2]+=h==g;obs[3]=mx(obs[3],-gap);
 if(other){obs[4]=mx(obs[4],-gap);obs[5]+=norm(slip);}
 if(other&&store){
  if(i<j)writeHit(i,j,gap,s,t,norm(slip));
  else writeHit(j,i,gap,t,s,norm(slip));
 }
 if(gap>=0)return;
 obs[6]++;obs[7]+=gap<-.01;obs[8]-=gap;obs[9]+=other;
 double w0=(1-s)*movable(i),w1=s*movable(i+1),w2=(1-t)*movable(j),w3=t*movable(j+1);
 double total=w0*w0+w1*w1+w2*w2+w3*w3;
 if(total<1e-8){obs[10]++;return;}
 if(!solve)return;
 Vec c=mul(sub(mul(n,-gap),limited(slip,-gap*friction)),.85/mx(total,.15));
 sum(i,c,w0);sum(i+1,c,w1);sum(j,c,-w2);sum(j+1,c,-w3);
}
#define DIM 1536
#define S 3.125
typedef struct {double center,scale;} Axis;
INL Axis fit(double lo,double hi){
 // Keep the original grid (including traversal order) wherever it fits.
 if(lo*S>=-DIM/2&&hi*S<DIM/2)return (Axis){0,S};
 // Recenter first. Only widen bins on axes that need it. Leave room for
 // roundoff at both outer faces, including the exclusive upper boundary.
 return (Axis){(lo+hi)*.5,mn(S,(DIM-2)/mx(hi-lo,EPS))};
}
INL int cell(Axis axis,double q){return (int)__builtin_floor((q-axis.center)*axis.scale)+DIM/2;}
INL double pad(int i){return mx(radius[i],radius[i+1])+.0005001;}
static int xy[DIM*DIM],counts[DIM],start[DIM+1],touched[DIM*DIM];
/* Sort by overlapping z slices, then linked lists in the xy plane. A pair
   belongs to the first cell of its common box. A long segment visits every
   cell it spans. Only the broad phase uses the fitted grid. */
static int contacts(){
 top=base;ZERO(counts,DIM);nh=0;
 // Fit the exact padded segment boxes anew after each motion. Empty pores
 // contribute neither an envelope nor candidates.
 Vec lo=v(__builtin_inf(),__builtin_inf(),__builtin_inf()),hi=mul(lo,-1);
 for(int h=0;h<H;h++)if(hair[h].total>0)for(int i=hair[h].start;i<hair[h].end;i++){
  double r=pad(i);V3 a=pos[i],b=pos[i+1];
  if(!__builtin_isfinite((double)a.x+a.y+a.z+b.x+b.y+b.z))return 6;
  lo.x=mn(lo.x,mn(a.x,b.x)-r);hi.x=mx(hi.x,mx(a.x,b.x)+r);
  lo.y=mn(lo.y,mn(a.y,b.y)-r);hi.y=mx(hi.y,mx(a.y,b.y)+r);
  lo.z=mn(lo.z,mn(a.z,b.z)-r);hi.z=mx(hi.z,mx(a.z,b.z)+r);
 }
 if(lo.x>hi.x){hitbase=top;return 0;}
 Axis X=fit(lo.x,hi.x),Y=fit(lo.y,hi.y),Z=fit(lo.z,hi.z);
 for(int h=0;h<H;h++)if(hair[h].total>0)for(int i=hair[h].start;i<hair[h].end;i++){
  double r=pad(i);V3 a=pos[i],b=pos[i+1];
  int begin=cell(Z,mn(a.z,b.z)-r),end=cell(Z,mx(a.z,b.z)+r);
  if(begin<0||end>=DIM)return 5;
  for(int z=begin;z<=end;z++)counts[z]++;
 }
 start[0]=0;
 for(int z=0;z<DIM;z++){
  // Many long edges can exhaust the index buffer before link allocation.
  if(counts[z]>__INT_MAX__-start[z])return 1;
  start[z+1]=start[z]+counts[z];counts[z]=start[z];
 }
 int *edges=SPACE(int,start[DIM]);if(failed)return 1;
 for(int h=0;h<H;h++)if(hair[h].total>0)for(int i=hair[h].start;i<hair[h].end;i++){
  double r=pad(i);V3 a=pos[i],b=pos[i+1];
  int begin=cell(Z,mn(a.z,b.z)-r),end=cell(Z,mx(a.z,b.z)+r);
  for(int z=begin;z<=end;z++)edges[counts[z]++]=i;
 }
 // Bound link storage using the actual occupied area of the busiest slice.
 U cap=1;
 for(int z=0;z<DIM;z++)if((start[z+1]-start[z])*4>(int)cap)cap=4*(start[z+1]-start[z]);
 Link *links=SPACE(Link,cap);hitbase=top;
 if(failed)return 1;
 for(int z=0;z<DIM;z++){
  int used=0;U size=1;
  for(int k=start[z];k<start[z+1];k++){
   int i=edges[k];double r=pad(i);V3 a=pos[i],b=pos[i+1];
   int x0=cell(X,mn(a.x,b.x)-r),x1=cell(X,mx(a.x,b.x)+r),y0=cell(Y,mn(a.y,b.y)-r),y1=cell(Y,mx(a.y,b.y)+r);
   if(x0<0||x1>=DIM||y0<0||y1>=DIM)return 5;
   if(size+(x1-x0+1)*(y1-y0+1)>cap){
    U more=cap+(x1-x0+1)*(y1-y0+1);
    if(!alloc((U64)more*sizeof(Link)))return 1;
    U offset=more*sizeof(Link);
    for(U l=nh;l>0;l--)*(Hit*)(hitbase+offset+(l-1)*32)=*(Hit*)(hitbase+(l-1)*32);
    hitbase+=offset;cap+=more;
   }
   int z0=cell(Z,mn(a.z,b.z)-r);
   for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){
    int bin=y*DIM+x;
    for(int l=xy[bin];l;l=links[l].next){
     int j=links[l].id;
     if(j+1==i&&owner[j]==owner[i])continue;
     V3 c=pos[j],d=pos[j+1];double w=pad(j),m=r+w;
     if(mn(c.x,d.x)>mx(a.x,b.x)+m||mn(a.x,b.x)>mx(c.x,d.x)+m||
        mn(c.y,d.y)>mx(a.y,b.y)+m||mn(a.y,b.y)>mx(c.y,d.y)+m||
        mn(c.z,d.z)>mx(a.z,b.z)+m||mn(a.z,b.z)>mx(c.z,d.z)+m)continue;
     if((x0!=x&&cell(X,mn(c.x,d.x)-w)!=x)||(y0!=y&&cell(Y,mn(c.y,d.y)-w)!=y)||(z0!=z&&cell(Z,mn(c.z,d.z)-w)!=z))continue;
     test(i,j,m);
    }
    if(!xy[bin])touched[used++]=bin;
    links[size]=(Link){i,xy[bin]};xy[bin]=size++;
   }
  }
  for(int i=0;i<used;i++)xy[touched[i]]=0;
  if(failed)return 1;
 }
 obs[11]=nh;return 0;
}
static void stretch(int i,int wp,int wq){
 Vec a=read(pos[i]),b=read(pos[i+1]),d=sub(b,a);double L=norm(d);
 if(wp+wq==0)return;
 if(L<1e-12){
  Vec ref=sub(read(orig[i+1]),read(orig[i]));
  if(wp)pos[i]=pack(madd(a,ref,-1./(wp+wq)));
  if(wq)pos[i+1]=pack(madd(b,ref,1./(wp+wq)));
  return;
 }
 double t=(1-len[i]/L)/(wp+wq);
 if(wp)pos[i]=pack(madd(a,d,t));if(wq)pos[i+1]=pack(madd(b,d,-t));
}
INL double wall(int i){
 Four f=plane[i];if(f.w>5)return 1;
 return f.w+dot(sub(read(pos[i]),read(orig[i])),v(f.x,f.y,f.z))-mn(.5*arc[i],radius[i]);
}
#include "length.h"
static void project(){
 for(int h=0;h<H;h++){
  Hair r=hair[h];if(r.total==0)continue;
  for(int i=r.start+1;i<=r.end;i++)if(movable(i)){
    Four u=delta[i];
    if(u.w>0)pos[i]=pack(madd(read(pos[i]),limited(mul(v(u.x,u.y,u.z),1/mx(1,u.w)),.018),1));
  }
  for(int iter=0;iter<1;iter++){
   for(int i=r.start;i<r.end;i++)stretch(i,i!=r.start,i+1!=r.end||r.free);
   for(int i=r.end-1;i>=r.start;i--){
    int j=i+1;
    stretch(i,i!=r.start,j!=r.end||r.free);
    double gap=wall(j);Four f=plane[j];
    if(gap<0&&movable(j))pos[j]=pack(madd(read(pos[j]),v(f.x,f.y,f.z),mn(.03,-gap)));
   }
  }
  for(int k=0;k<8;k++)if(!axial(r))break;
 }
}
API int advance(double gx,double gy,double gz,double drive,double mu,double ax,double ay,double az){
 // Verlet with inertial damping and a rest-curvature term. Each section's
 // shared press direction is scaled by arc and taper towards attachments.
 Vec gravity=mul(v(gx,gy,gz),.00016); // 1000 * (.0004 s)^2
 for(int h=0;h<H;h++){
  Hair r=hair[h];
  for(int i=r.start;i<=r.end;i++){
   Vec a=read(pos[i]);delta[i]=(Four){0,0,0,0};
   if(movable(i)){
    Vec rest=read(orig[i]),disp=sub(a,rest),vel=sub(a,read(last[i]));
    Vec impulse=madd(gravity,vel,.54);
    if(i<r.end){
     Vec left=sub(read(last[i-1]),read(orig[i-1])),right=sub(read(pos[i+1]),read(orig[i+1]));
     impulse=madd(impulse,madd(madd(left,right,1),disp,-2),.075);
    }
    double t=arc[i]/mx(.001,r.total),gate=4*t*(1-t);
    impulse=madd(impulse,disp,-.024);
    if(drive&&r.press)impulse=madd(impulse,sub(mul(v(ax,ay,az),drive*r.press*gate),disp),.24*gate);
    pos[i]=pack(madd(a,limited(impulse,.033),1));
   }
   last[i]=pack(a);
  }
 }
 ZERO(obs,40);friction=mu;solve=1;store=0;
 int e=contacts();if(e)return e;project();return 0;
}
API int measure(){
 ZERO(obs,40);solve=0;store=1;
 int e=contacts();if(e)return e;
 for(int h=0;h<H;h++){
  Hair r=hair[h];double path=0;
  for(int i=r.start;i<=r.end;i++){
   double diff=norm(sub(read(pos[i]),read(orig[i])));
   if(!(diff>=0&&diff<1000))return 6;
   if(i==r.start)obs[12]=mx(obs[12],diff);
   if(!r.free&&i==r.end)obs[13]=mx(obs[13],diff);
   if(i==r.end&&r.free)obs[14]+=diff;
   obs[15]+=diff;obs[16]=mx(obs[16],diff);
   if(i<r.end){
    double d=norm(sub(read(pos[i]),read(pos[i+1])));
    path+=d;
    if(len[i]>.00001)obs[17]=mx(obs[17],__builtin_fabs(d/len[i]-1));
   }
   double w=wall(i);if(w<-.0001){obs[18]++;obs[19]=mx(obs[19],-w);}
  }
  if(r.total>.00001)obs[20]=mx(obs[20],__builtin_fabs(path/r.total-1));else obs[25]++;
  obs[21]+=r.free;
 }
 obs[14]/=mx(1,obs[21]);obs[15]/=M;
 return 0;
}
