// The days of one loc, one after the other: hair grows, falls and arrives, and every stroke of the day moves what is there.
// loc.js fills the arrays, calls `go`, and reads them again. Here are the laws, step 1 to 8; what each number means, how sure
// it is and where it is to come from stands in laws.js, the reasons in docs/.
//
// Built by build.mjs into days.js. No library, own exp: the same bits in Node and in every browser.
// Units: mm, days, kPa. A piece is 2 mm of the hair of average speed. Piece 0 is the tip end.
#define export(name) __attribute__((export_name(#name))) name
#define each(i,n) for(int i=0;i<(n);i++)
typedef double number;
extern unsigned char __heap_base;

// Same order as `settings`, `holes`, `pieces`, `gones` in loc.js.
enum {DAY,SIZE,FROM,FALLEN,LOST,LOSTMM,CUTMM,FARTHEST,G0,NIGHT,OWN,WIDE,REST,NEWHAIR,WIND,WINDSHARE,LOOPS,LOSS,TAIL,STIR,SQUASH,PACK,PACKLOOSE,PACKCOIL,PACKLOCKED,PACKHOLD,STIFFEN,SHRINK,UNTWIST,DRAWIN,ENDFREE,HALF,WAYS,SETTINGS=64};
enum {RUN,AREA,FIRST,BORN,STOPS,FALLS,NEXT,SPEED,GEN,OUT,CHANCE,FULL,BORNAT,STOPAT,GONEMM,CUTOFF,CUTAT,NATURAL,HOLES};
enum {HAIRS,HAIR,VOLUME,TIPS,ROOTS,TIPTURNS,ROOTTURNS,HOLDS,ORD,PACKING,CONT,ADDED,STEADY,OPENS,OWNCOIL,STYLE,LUCK,FORCE,HELD,GAIN,MESS,SLIPS,DEEP,KEEP,PASS,FIT,UP,DOWN,WOUND,PIECES};
enum {WHO,GENERATION,TIP,ROOT,HAIRSPEED,BIRTH,OLD,LUCKY,LOOSE,AGE,BROKEN,FREE,GONES};
// A day: how far its water wets the hair (0 to 1), how the hair is twisted at its end (0 = not, else number of the way + 1), friction of its strokes against the usual one, strokes.
enum {WET,TWIST,SLICK,STROKES,RUBS=0,PRESS,SLIDE,FADE,ATNIGHT,STROKE,DAYSIZE=STROKES+4*STROKE};
// A way of twisting: order, hair per mm of loc, share of the shortening in water that it keeps away, share of it that water opens, loc below the new growth that is twisted too [mm].
enum {TOORDER,TOCOIL,TOSTEADY,TOOPENS,TOREACH,WAY};
static const number piece=2;
static number *S,*H,*P,*F,*G,*D;static int count,room,goneRoom,dayRoom;
#define hole(name) (H+(name)*count)
#define part(name) (P+(name)*room)
#define fell(name) (F+(name)*goneRoom)

static inline number least(number a,number b){return a<b?a:b;}
static inline number most(number a,number b){return a>b?a:b;}
static inline int whole(number x){return (int)__builtin_floor(x);}
/** e to the power x for x from -700 to 700, as in mathx.js (fdlibm), without a branch, so that two at a time can be worked out. */
static inline number power(number x){
 x=x<-700?-700:x;x=x>700?700:x;
 const number ln2hi=6.93147180369123816490e-01,ln2lo=1.90821492927058770002e-10,ln2=.6931471805599453,k=__builtin_floor(x/ln2+.5),h=x-k*ln2hi,l=k*ln2lo,r=h-l,t=r*r;
 const number c=r-t*(1.66666666666666019037e-01+t*(-2.77777777770155933842e-03+t*(6.61375632143793436117e-05+t*(-1.65339022054652515390e-06+t*4.13813679705723846039e-08)))),y=1-((l-r*c/(2-c))-h);
 union {unsigned long long bits;number value;} two;two.value=k+6755399441055744.;two.bits=(two.bits+1023)<<52;return y*two.value;
}
/** Shares the memory: arrays for `c` holes, `r` pieces, `g` fallen hairs, `d` days. Gives the bytes that are needed. */
int export(place)(int c,int r,int g,int d){
 count=c;room=r;goneRoom=g;dayRoom=d;number *p=(number *)(((unsigned long)&__heap_base+15)&~15ul);
 S=p;p+=SETTINGS;H=p;p+=HOLES*c;P=p;p+=PIECES*r;F=p;p+=GONES*g;G=p;p+=d+2;D=p;p+=DAYSIZE*d;return (int)(unsigned long)p;
}
int export(where)(int list){number *a[]={S,H,P,F,G,D};return (int)(unsigned long)a[list];}

static int pieceOf(number x){const int i=whole(x/piece+1e-12)-(int)S[FROM],n=(int)S[SIZE];return i<0?0:i>=n?n-1:i;}
/** Volume of the first `mm` of a hair against its full cross section [mm]. A hair is thin at the tip it was born with: thickness .4 + .6 smooth(mm / own), as in
 *  fibre.js. This is the exact sum of its square, so that what is taken out of the books is what was laid in, in steps of any size. */
static number filled(number mm,number own){const number u=mm<=0?0:mm>=own?1:mm/own,u2=u*u,u3=u2*u;return own*(.16*u+.48*(u3-u2*u2/2)+.36*u2*u3*(1.8-2*u+u2*4/7))+(mm>own?mm-own:0);}
/** Lays hair of hole k from place a to b into the pieces, `sign` -1 takes it out. `start` = place of the tip it was born with, NaN when it is as thick there as everywhere. */
static void lay(int k,number a,number b,number speed,number sign,number start){
 number *hairs=part(HAIRS),*hair=part(HAIR),*volume=part(VOLUME);const number area=hole(AREA)[k],own=most(1e-6,S[NEWHAIR]);
 for(number x=a;x<b-1e-12;){
  const int i=whole(x/piece+1e-12),j=i-(int)S[FROM];const number end=least(b,(i+1)*piece),l=(end-x)*speed;
  hairs[j]+=sign*(end-x)/piece;hair[j]+=sign*l;volume[j]+=sign*area*(start==start?filled(speed*(end-start),own)-filled(speed*(x-start),own):l);x=end;
 }
}
/** One more loose end in a piece: it has no windings yet, so the mean of the others falls. */
static void addEnd(number *ends,number *turns,int i){turns[i]*=ends[i]/(ends[i]+1);ends[i]+=1;}
static int isOld(int k){return hole(GEN)[k]==0&&hole(FIRST)[k]>0;}
static int stoodOnDay0(int k){return isOld(k)&&hole(BORN)[k]<0;}
/** How the present hair of hole k was on day 0: 0 = not there yet, 1 = with a cut or broken end, 2 = with the thin tip it was born with. */
static int kindOf(int k){return stoodOnDay0(k)?1+(hole(NATURAL)[k]>0):0;}
/** Place where a hair would have begun if all of it had grown with its speed since then; NaN when its tip was cut before day 0. What stood on day 0 (below the run r) counts 1 mm of hair for each mm. */
static number begins(int k,number speed,number born,int old){const number r=hole(RUN)[k];return old==1?0./0.:old?r-hole(FIRST)[k]/speed:born+r;}
/** Is the present hair of hole k as thick as it gets where it leaves the skin at the growth b? */
static int isFull(int k,number b){const int old=kindOf(k);return old==1||hole(SPEED)[k]*(b-(old?0:hole(BORNAT)[k]))+(old?hole(FIRST)[k]:0)>1.2*S[NEWHAIR];}
/** Hair that the present hair of hole k made between the growth a and b of today. */
static void grow(int k,number a,number b){
 if(hole(GEN)[k]<0)return;
 const number from=most(a,hole(BORNAT)[k]),to=least(b,hole(STOPAT)[k]);if(!(to>from))return;
 const number s=hole(SPEED)[k],r=hole(RUN)[k];lay(k,from+r,to+r,s,1,isFull(k,from)?0./0.:begins(k,s,hole(BORNAT)[k],kindOf(k)));
}
/** Place of the tip of the hair of hole k: where it was born, how long it was on day 0, or where it was cut last. */
static number tipOf(int k){return most((stoodOnDay0(k)?-hole(FIRST)[k]:most(0,hole(BORNAT)[k]))+hole(RUN)[k],hole(CUTAT)[k]);}
/** Takes hair of hole k between two places out of the pieces and gives its length [mm]. `born` = growth at its birth, 0 for hair that stood on the head on day 0; `old` as in `kindOf`. */
static number away(int k,number from,number to,number speed,number born,int old){
 const number r=hole(RUN)[k];number mm=0;
 if(old&&from<r){const number end=least(to,r);if(end>from){lay(k,from,end,1,-1,old==1?0./0.:r-hole(FIRST)[k]);mm+=end-from;}}
 const number a=most(from,born+r);if(to>a){lay(k,a,to,speed,-1,begins(k,speed,born,old));mm+=speed*(to-a);}
 return mm;
}
/** Hair from a loose root end at the place x up to the first hold that another hair has on it: every second hold, and 50 mm at most, as in step 3 of `tangle`. */
static number slackAt(number x,number tip){
 const number *holds=part(HOLDS);number sum=0,at=x;
 for(int i=pieceOf(x-1e-9);i>=0&&at>tip;i--){const number from=(S[FROM]+i)*piece,l=at-from,more=(.5*holds[i]+1./50)*l;if(sum+more>=1)return x-most(tip,at-l*(1-sum)/more);sum+=more;at=from;}
 return x-most(tip,at);
}
/** The hair of hole k comes out of the skin. Its root end is loose in the loc from now on. */
static void falls(int k){
 const int q=(int)S[FALLEN]++,old=kindOf(k);const number r=hole(RUN)[k],root=hole(STOPS)[k]<=0?0:hole(STOPAT)[k],born=old?0:most(0,hole(BORNAT)[k]);
 hole(OUT)[k]=1;fell(WHO)[q]=k;fell(GENERATION)[q]=hole(GEN)[k];fell(TIP)[q]=tipOf(k);fell(ROOT)[q]=most(root+r,fell(TIP)[q]);fell(HAIRSPEED)[q]=hole(SPEED)[k];fell(BIRTH)[q]=born;fell(OLD)[q]=old;fell(LUCKY)[q]=hole(CHANCE)[k];fell(LOOSE)[q]=1;fell(AGE)[q]=fell(BROKEN)[q]=0;fell(FREE)[q]=slackAt(fell(ROOT)[q],fell(TIP)[q]);
 addEnd(part(ROOTS),part(ROOTTURNS),pieceOf(fell(ROOT)[q]-1e-9));
}
/** The hair of hole k as it stands on day 0, from its tip to the skin; `cut` = its tip was cut, so it is as thick as the rest. */
void export(first)(int k,int cut){const number l=hole(FIRST)[k],r=hole(RUN)[k];hole(NATURAL)[k]=!cut;lay(k,r-l,r,1,1,cut?0./0.:r-l);addEnd(part(TIPS),part(TIPTURNS),pieceOf(r-l));}
/** Last day of the hair of hole k before its hole gets the next one. */
void export(last)(int k){const int d=(int)(S[DAY]-S[G0]);if(!(hole(OUT)[k]>0)&&hole(GEN)[k]>=0)falls(k);grow(k,G[d],G[d+1]);hole(FULL)[k]=0;hole(CUTAT)[k]=-1e18;}

/** Loose hair is combed together, stretched and turned into the loc: all new growth and, below it, the first `TOREACH` mm of the loc. What is locked
 *  already keeps its shape, and a coil or twist that is still in order is not stretched. Every piece remembers how much of its order comes from
 *  twisting, and in which ways it was twisted. */
void export(retwist)(int way){
 const number *w=S+WAYS+way*WAY,*hairs=part(HAIRS),*hair=part(HAIR),*holds=part(HOLDS);number *order=part(ORD),*contour=part(CONT),*packing=part(PACKING),*added=part(ADDED),*steady=part(STEADY),*opens=part(OPENS),*style=part(STYLE),below=0;
 for(int i=(int)S[SIZE]-1;i>=0;i--){
  if(!(hairs[i]>0))continue;
  const number h=holds[i]*S[HALF],open=1/(1+h*h),o=order[i];if(open*(1-o)<.5&&(below+=hair[i]/hairs[i]/contour[i])>w[TOREACH])break;
  const number more=most(0,w[TOORDER]-o)*open,had=added[i],all=had+more;order[i]=o+more;contour[i]+=(w[TOCOIL]-contour[i])*more/w[TOORDER];if(packing[i]<S[PACKCOIL])packing[i]+=(S[PACKCOIL]-packing[i])*open;
  if(more>0){steady[i]=(steady[i]*had+w[TOSTEADY]*more)/all;opens[i]=(opens[i]*had+w[TOOPENS]*more)/all;added[i]=all;if(more>had)style[i]=way+1;}
 }
}
/** Fallen hairs without a hold drop out after two weeks. A hair has none with the chance exp(-holds along it). `days` = 1 at the end of a day, 0 when it is only asked who falls now. */
static void drop(int days){
 number *holds=part(HOLDS);
 for(int q=0;q<(int)S[FALLEN];q++){
  if(!(fell(LOOSE)[q]>0))continue;
  const number tip=fell(TIP)[q],root=fell(ROOT)[q];number sum=0;for(int i=pieceOf(tip),end=pieceOf(root);i<=end&&sum<20;i++)sum+=holds[i]*piece;
  if(fell(LUCKY)[q]>=power(-sum)){fell(LOOSE)[q]=0;continue;}
  if((fell(AGE)[q]+=days)<14)continue;
  const int k=(int)fell(WHO)[q];const number made=away(k,tip,root,fell(HAIRSPEED)[q],fell(BIRTH)[q],(int)fell(OLD)[q]);S[LOST]+=!(fell(BROKEN)[q]>0);S[LOSTMM]+=made;hole(GONEMM)[k]+=made;
  number *t=part(TIPS)+pieceOf(tip),*e=part(ROOTS)+pieceOf(root-1e-9);*t=most(0,*t-1);*e=most(0,*e-1);
  const int end=(int)(S[FALLEN]-=1);each(a,GONES)F[a*goneRoom+q]=F[a*goneRoom+end];q--;
 }
}
/** What becomes of a hair that a hand has just taken: 0 = what nothing holds in the loc is gone at once, 1 = all of it is gone, 2 = it lies in the loc like one that fell by itself. */
static void taken(int away){const int q=(int)S[FALLEN]-1;if(away==1)fell(LUCKY)[q]=0;if(away!=2)fell(AGE)[q]=14;drop(0);}
/** The hair of hole k is pulled out of the skin now. */
void export(pluck)(int k,int away){falls(k);taken(away);}
/** The hair of hole k breaks at the place x, or is cut there. Its outer part is a loose hair from now on; what stands grows on, with a blunt end. */
void export(snap)(int k,number x,int away){
 const number tip=tipOf(k);if(hole(OUT)[k]>0||hole(GEN)[k]<0||!(tip<x))return;
 const int q=(int)S[FALLEN]++,old=kindOf(k);
 fell(WHO)[q]=k;fell(GENERATION)[q]=hole(GEN)[k];fell(TIP)[q]=tip;fell(ROOT)[q]=x;fell(HAIRSPEED)[q]=hole(SPEED)[k];fell(BIRTH)[q]=old?0:most(0,hole(BORNAT)[k]);fell(OLD)[q]=old;fell(LUCKY)[q]=hole(CHANCE)[k];fell(LOOSE)[q]=fell(BROKEN)[q]=1;fell(AGE)[q]=0;fell(FREE)[q]=slackAt(x,tip);
 addEnd(part(ROOTS),part(ROOTTURNS),pieceOf(x-1e-9));hole(CUTAT)[k]=x;addEnd(part(TIPS),part(TIPTURNS),pieceOf(x));taken(away);
}
/** A hand takes a part of the fallen hair q out of this loc: what lies between two places, one of them beyond an end of the hair. When both are, the whole hair is gone, and the last one of the list takes its number. */
void export(clip)(int q,number from,number to){
 const int k=(int)fell(WHO)[q];const number tip=fell(TIP)[q],root=fell(ROOT)[q],a=most(from,tip),b=least(to,root);if(!(a<b)||(a>tip&&b<root))return;
 const number made=away(k,a,b,fell(HAIRSPEED)[q],fell(BIRTH)[q],(int)fell(OLD)[q]);S[LOSTMM]+=made;hole(GONEMM)[k]+=made;
 if(b>=root){number *e=part(ROOTS)+pieceOf(root-1e-9);*e=most(0,*e-1);if(a>tip){addEnd(part(ROOTS),part(ROOTTURNS),pieceOf(a-1e-9));fell(ROOT)[q]=a;fell(FREE)[q]=slackAt(a,tip);return;}}
 number *t=part(TIPS)+pieceOf(tip);*t=most(0,*t-1);if(b<root){addEnd(part(TIPS),part(TIPTURNS),pieceOf(b));fell(TIP)[q]=b;return;}
 S[LOST]+=!(fell(BROKEN)[q]>0);const int end=(int)(S[FALLEN]-=1);each(i,GONES)F[i*goneRoom+q]=F[i*goneRoom+end];
}
/** Everything that lies nearer to the tip than the place x is cut off. Every hair that was cut has a new, blunt end there. */
void export(cut)(number x){
 number *hairs=part(HAIRS),*hair=part(HAIR),*volume=part(VOLUME),*tips=part(TIPS),*roots=part(ROOTS),*tipTurns=part(TIPTURNS),*rootTurns=part(ROOTTURNS),*holds=part(HOLDS),*held=part(HELD);const int j=pieceOf(x);const number had=hair[j],now=G[(int)(S[DAY]-S[G0])];
 each(k,count){
  if(hole(OUT)[k]>0||hole(GEN)[k]<0||hole(BORN)[k]>S[DAY])continue;
  const int old=kindOf(k);const number tip=tipOf(k),root=(hole(STOPS)[k]<=0?0:least(hole(STOPAT)[k],now))+hole(RUN)[k],to=least(x,root);if(!(tip<to))continue;
  const number mm=away(k,tip,to,hole(SPEED)[k],old?0:most(0,hole(BORNAT)[k]),old);hole(CUTOFF)[k]+=mm;S[CUTMM]+=mm;
  if(pieceOf(tip)==j)tips[j]=most(0,tips[j]-1);
  hole(CUTAT)[k]=to;addEnd(tips,tipTurns,pieceOf(to));
 }
 for(int q=0;q<(int)S[FALLEN];q++){
  const int k=(int)fell(WHO)[q];const number tip=fell(TIP)[q],root=fell(ROOT)[q],to=least(x,root);if(!(tip<x))continue;
  const number mm=away(k,tip,to,fell(HAIRSPEED)[q],fell(BIRTH)[q],(int)fell(OLD)[q]);hole(CUTOFF)[k]+=mm;S[CUTMM]+=mm;
  if(pieceOf(tip)==j)tips[j]=most(0,tips[j]-1);
  if(root>x){fell(TIP)[q]=x;addEnd(tips,tipTurns,j);continue;}
  if(pieceOf(root-1e-9)==j)roots[j]=most(0,roots[j]-1);
  S[LOST]+=!(fell(BROKEN)[q]>0);const int end=(int)(S[FALLEN]-=1);each(a,GONES)F[a*goneRoom+q]=F[a*goneRoom+end];q--;
 }
 each(i,j)hairs[i]=hair[i]=volume[i]=tips[i]=roots[i]=tipTurns[i]=rootTurns[i]=holds[i]=held[i]=0;
 if(had>0)held[j]*=hair[j]/had;
}
/** Lets the compiler work on two pieces at a time: the arrays never overlap. */
#define pieces2(i,n) _Pragma("clang loop vectorize(assume_safety)") for(int i=0;i<(n);i++)
/** Steps 6 to 8: how orderly, how dense and how long every piece is after the strokes of a day.
 *  Order has two parts. What a coil brings along of its own hair stays through water. What a twist added (`ADDED`) is hair that was pulled straight for it: in water
 *  it goes back towards its own coil, and the twist is lost in the same measure, as far as its way of twisting lets it open (`OPENS`). `STEADY` = share of the
 *  shortening that a twist keeps away: two strands that lie round each other hold each other, one twisted strand does not.
 *  Hair that leaves a twist springs apart at once, as far as no holds keep it; the slow way to the final packing comes on top. */
static void settle(int n,number wet){
 const number *hair=part(HAIR),*force=part(FORCE),*holds=part(HOLDS),*mess=part(MESS),*steady=part(STEADY),*opens=part(OPENS),*own=part(OWNCOIL);number *order=part(ORD),*packing=part(PACKING),*contour=part(CONT),*added=part(ADDED);
 const number stir=S[STIR],pack=S[PACK],loosely=S[PACKLOOSE],coiled=S[PACKCOIL],locked=S[PACKLOCKED],hold2=S[PACKHOLD]*S[PACKHOLD],stiffen=S[STIFFEN],rest=S[REST],draw=S[DRAWIN],shrink=wet*S[SHRINK],untwist=wet>0?S[UNTWIST]:0;
 pieces2(i,n){
  const number f=force[i],h=holds[i],close=h*h/(h*h+hold2),stiff=h/stiffen,p=packing[i],c=contour[i],a=added[i],back=(rest-c)*shrink/(1+stiff*stiff)*(1-steady[i]*a),far=own[i]-c,way=far>.01?least(back,far)/far:wet,stay=power(-stir*f*(mess[i]+.02)),a1=a*stay*(1-untwist*opens[i]*way),o=most(0,order[i]-a)*stay+a1;
  const number puff=loosely+(coiled-loosely)*o,open=(coiled-loosely)*(order[i]-o)*(1-close),p0=p-open>loosely?p-open:p<loosely?p:loosely,c1=c+back;const int is=hair[i]>0;
  order[i]=is?o:order[i];added[i]=is?a1:a;packing[i]=is?p0+(puff+(locked-puff)*close-p0)*(1-power(-pack*f)):p;contour[i]=is?c1+(rest-c1)*(1-power(-draw*f))*h/(h+stiffen):c;
 }
}
/** What the strokes of a day do. */
static void tangle(const number *day){
 const int n=(int)S[SIZE];number *hairs=part(HAIRS),*hair=part(HAIR),*tips=part(TIPS),*roots=part(ROOTS),*tipTurns=part(TIPTURNS),*rootTurns=part(ROOTTURNS),*holds=part(HOLDS),*order=part(ORD),*packing=part(PACKING),*contour=part(CONT),*luck=part(LUCK);
 number *force=part(FORCE),*held=part(HELD),*gain=part(GAIN),*mess=part(MESS),*slips=part(SLIPS),*deep=part(DEEP),*keep=part(KEEP),*pass=part(PASS),*fit=part(FIT),*up=part(UP),*down=part(DOWN);
 // 1. Strokes that reach each piece: how far it gives way decides how much of a stroke works on its hairs. A free end goes along with what rubs it.
 number far=0;for(int i=n-1;i>=0;i--){const number l=hairs[i]>0?hair[i]/hairs[i]/contour[i]:0;deep[i]=far+l/2;far+=l;force[i]=0;gain[i]=0;}
 for(const number *s=day+STROKES;s<day+DAYSIZE&&s[RUBS]>0;s+=STROKE){
  const number rubs=s[RUBS]*(s[ATNIGHT]>0?S[NIGHT]:1)*S[OWN],press=s[PRESS],slide=s[SLIDE],fade=s[FADE],q2=S[SQUASH]*S[SQUASH];
  if(fade>0)pieces2(i,n)keep[i]=power(-deep[i]/fade);else pieces2(i,n)keep[i]=1;
  pieces2(i,n){const number p=packing[i],give=press/(p*p*p),g2=give*give,o=order[i];force[i]+=rubs*(g2/(g2+q2)*(1-o)+slide*o)*keep[i];}
 }
 const number end=S[ENDFREE];if(end>0)pieces2(i,n)force[i]*=1-power(-(far-deep[i])/end);
 pieces2(i,n)force[i]*=luck[i];
 // 2. Order around a place: the mean over about one coil turn (3 pieces to both sides); beyond the end of the loc there is nothing.
 each(i,n){number m=0;const int from=i<3?-i:-3,to=i>n-4?n-1-i:3;for(int j=from;j<=to;j++)m+=(4-(j<0?-j:j))*(1-order[i+j]);mess[i]=m/16;}
 // 3. Loose ends wind round what they touch. An end is free up to the first hold that another hair has on it, which is every second hold; hair without any
 //    goes round over 50 mm at most. `fit` = windings that still find room in a piece, `up` and `down` = in all pieces that an end can reach from here,
 //    towards the skin (tips) and towards the tip (root ends). In a coil or twist the hairs lie side by side and do not cross, so there is less to wind round.
 //    New hair that grew into a piece brings no holds, so their mean falls.
 //    `WOUND` = how far an end that began without a winding has come: 1 - e^-WOUND of its room.
 const number touch=S[WINDSHARE]/S[WIDE],wind=S[WIND];number *wound=part(WOUND);
 pieces2(i,n)wound[i]+=wind*force[i]*(1-order[i]);
 pieces2(i,n){
  const number l=hair[i],h=l>0?holds[i]*held[i]/l:holds[i],stop=.5*h+1./50,p=power(-stop*piece),open=touch*packing[i]*(1-order[i])-h;
  holds[i]=h;pass[i]=p;fit[i]=l>0&&open>0?open*(1-p)/stop:0;
 }
 number far1=0;for(int i=n-1;i>=0;i--){up[i]=far1=fit[i]+(i<n-1&&hairs[i]>0?pass[i]*least(1,hairs[i+1]/hairs[i]):0)*far1;}
 far1=0;each(i,n){down[i]=far1=fit[i]+(i&&hairs[i]>0?pass[i]*least(1,hairs[i-1]/hairs[i]):0)*far1;}
 number carry=0;each(i,n){
  if(i)carry*=hairs[i-1]>0?pass[i-1]*least(1,hairs[i]/hairs[i-1]):0;const number t=tips[i],top=up[i];
  if(t>0&&top>tipTurns[i]){const number made=(top-tipTurns[i])*(1-power(-wind*force[i]*(1-order[i])));tipTurns[i]+=made;carry+=2*made*t/top;}
  gain[i]+=carry*fit[i];
 }
 carry=0;for(int i=n-1;i>=0;i--){
  if(i<n-1)carry*=hairs[i+1]>0?pass[i+1]*least(1,hairs[i]/hairs[i+1]):0;const number r=roots[i],top=down[i];
  if(r>0&&top>rootTurns[i]){const number made=(top-rootTurns[i])*(1-power(-wind*force[i]*(1-order[i])));rootTurns[i]+=made;carry+=2*made*r/top;}
  gain[i]+=carry*fit[i];
 }
 // 4. A hold slips open when the loose side of one of its hairs is pulled through. That side has to slip through every hold it still has first: the chance
 //    falls with their number. Counted from the tips towards the skin, and for hairs that fell from their root end towards the tip.
 // With a product that lets hair slide it needs more holds for the same grip: the rule of a rope round a post, pull = e^(friction x angle).
 const number tail=S[TAIL]/day[SLICK];pieces2(i,n)keep[i]=power(-holds[i]*piece/tail);
 number loose=0;each(i,n){const number h=hairs[i];if(i)loose*=keep[i-1];loose+=tips[i];slips[i]=h>0?least(1,loose/h):0;if(roots[i]>0&&h>0)loose*=most(0,1-roots[i]/h);}
 loose=0;for(int i=n-1;i>=0;i--){const number h=hairs[i];if(i<n-1)loose*=keep[i+1];loose+=roots[i];if(h>0){slips[i]+=least(1,loose/h);if(tips[i]>0)loose*=most(0,1-tips[i]/h);}}
 // 5. Holds: from loose ends, from loops, minus those that slip open. Of the windings of one end only the outermost can.
 const number loss=S[LOSS],loops=S[LOOPS];
 pieces2(i,n){
  const number had=holds[i],l=hair[i],open=touch*packing[i]*(1-order[i])-had,lack=open>0?open:0,more=gain[i]/(l>0?l:1)+loops*(1-power(-wind*force[i]*(1-order[i])))*lack,h=(had+(more<lack?more:lack))*power(-loss*force[i]*slips[i]);
  holds[i]=l>0?h:had;held[i]=l;
 }
 pieces2(i,n){
  const number a=loss*force[i]*tail,t=tipTurns[i],r=rootTurns[i],t1=t>1e-6?t:1,r1=r>1e-6?r:1;
  tipTurns[i]=t>1e-6?t*power(-a*(1-power(-t1/tail))/t1):t;rootTurns[i]=r>1e-6?r*power(-a*(1-power(-r1/tail))/r1):r;
 }
 // 6. Order goes, faster beside places where it is gone already, and with every wash that lets twisted hair go back into its own coil.
 // 7. Packing follows the holds. 8. So does the length.
 settle(n,day[WET]);
 if(day[TWIST]>0)retwist((int)day[TWIST]-1);
}
/** Strokes, water and twisting that somebody chose, on top of the day that is over. Nothing grows meanwhile. */
void export(act)(void){tangle(D);drop(0);}
/** Goes on until a day. Gives 0 when it is there, 1 when holes are due to get a new hair before the day `DAY`+1 is over, 2 when the list of fallen hairs is full, 3 when there are too few pieces. */
int export(go)(number until,int hairsAreDone){
 number *born=hole(BORN),*stops=hole(STOPS),*fall=hole(FALLS),*next=hole(NEXT),*speed=hole(SPEED),*gen=hole(GEN),*out=hole(OUT),*full=hole(FULL),*run=hole(RUN),*area=hole(AREA),*hairs=part(HAIRS),*hair=part(HAIR),*volume=part(VOLUME);
 while(S[DAY]<until){
  const number day=S[DAY];const int d=(int)(day-S[G0]);const number a=G[d],b=G[d+1];
  const int need=whole((b+S[FARTHEST])/piece)-(int)S[FROM]+1;if(need>room)return 3;
  for(int i=(int)S[SIZE];i<need;i++){part(ORD)[i]=part(ADDED)[i]=part(STEADY)[i]=part(OPENS)[i]=part(STYLE)[i]=0;part(PACKING)[i]=S[PACKLOOSE];part(CONT)[i]=part(OWNCOIL)[i]=S[REST];}
  if(need>S[SIZE])S[SIZE]=need;
  if(!hairsAreDone){int due=0,fallen=0;each(k,count){due|=next[k]<=day+1;fallen+=gen[k]>=0&&fall[k]<=day+1&&!(out[k]>0);}if((int)S[FALLEN]+fallen>=goneRoom)return 2;if(due)return 1;}
  hairsAreDone=0;
  each(k,count){
   if(stops[k]>day&&born[k]<day+1){
    // A hair of full thickness that grows all day: its new hair is one or two short stretches.
    if(full[k]>0&&stops[k]>=day+1){
     const number x=a+run[k],y=b+run[k],s=speed[k],q=s*area[k];const int i=whole(x/piece+1e-12),j=i-(int)S[FROM];const number edge=(i+1)*piece,l=least(y,edge)-x;
     hairs[j]+=l/piece;hair[j]+=s*l;volume[j]+=q*l;if(y>edge){const number m=y-edge;hairs[j+1]+=m/piece;hair[j+1]+=s*m;volume[j+1]+=q*m;}
    }else{grow(k,a,b);full[k]=isFull(k,b);}
   }
   if(fall[k]<=day+1&&!(out[k]>0)&&gen[k]>=0)falls(k);
   if(born[k]>=day&&born[k]<day+1&&gen[k]>=0){out[k]=fall[k]<=day+1;addEnd(part(TIPS),part(TIPTURNS),pieceOf(hole(BORNAT)[k]+run[k]));}
  }
  tangle(D+DAYSIZE*d);drop(1);S[DAY]=day+1;
 }
 return 0;
}
