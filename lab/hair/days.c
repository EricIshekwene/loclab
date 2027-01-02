// The days of one loc, one after the other: hair grows, falls and arrives, and every stroke of the day moves what is there.
// loc.js fills the arrays, calls `enter`, then `go`, then `leave`, and reads them again. Here are the laws, step 1 to 10; what each
// number means, how sure it is and where it is to come from stands in laws.js, the reasons in docs/.
//
// Every tangle is an entry of its own: two hairs, the place where they are wound round each other, the day on which that happened,
// and which of the two made it with a loose end. So the loc knows at any time which hairs hold it together. A tangle goes when one
// of its hairs is pulled through it, when its hair is cut or taken out, or when a hand draws two locs apart.
//
// Built by build.mjs into days.js. No library, own exp and logarithm: the same bits in Node and in every browser.
// Units: mm, days, kPa. A piece is 2 mm of the hair of average speed. Piece 0 is the tip end.
#define export(name) __attribute__((export_name(#name))) name
#define each(i,n) for(int i=0;i<(n);i++)
typedef double number;
typedef unsigned word;
typedef unsigned short half;
typedef unsigned long long big;
extern unsigned char __heap_base;

// Same order as the lists in lists.js.
enum {DAY,SIZE,FROM,FALLEN,LOST,LOSTMM,CUTMM,FARTHEST,G0,NIGHT,OWN,WIDE,REST,NEWHAIR,WIND,WINDSHARE,LOOPS,LOSS,TAIL,STIR,SQUASH,PACK,PACKLOOSE,PACKCOIL,PACKLOCKED,PACKHOLD,STIFFEN,SHRINK,UNTWIST,DRAWIN,ENDFREE,HALF,
 SEED,LOC,BROAD,LONG,REACHTIPS,REACHROOTS,REACHHOOKS,SCALESWITH,SCALESAGAINST,FRICTION,WETTER,SKIN,SINCE,KNOTS,TWISTHOLDS,HOOKHOLDS,DRAG,DRAGAT,DRAGPOWER,HALVES=75,COMBED,WORNOFF,TORN,TEARS,OUTER=82,WEAROFF,WEARIN,BARE,LINTS,LINTOUT,CATCHES,CATCHAT,HOLDSWITH,BREAKSAT,TOGETHER,PULLS,HANGS,HANGAT,LOAD,SLIDEWET,SOFTER,AWAKE,OILS,FILMS,FILMAT,GELS,GELLASTS,FLATTENS,FLATAT,RINSES,STICKS,CURLDRAG,DAMP,DAMPSINCE,ONE,GREASE,GREASEAT,OILED,FLAKES,OILSTAYS=119,TEARAT=124,GATHERED,PULLED,CURLY,CURLLEAST,CURLTOUCH,CURLHOOKS,CURLLASTS,KNEADS,DRAWNIN,THINS,NEWTON,SOAKS,WAYS=140,PATHS=200,STYLES=20,SETTINGS=220};
enum {RUN,AREA,FIRST,BORN,STOPS,FALLS,NEXT,SPEED,GEN,OUT,FULL,BORNAT,STOPAT,GONEMM,CUTOFF,CUTAT,NATURAL,BREAKS,NAME,ACROSS,ALONG,STRETCHX,STRETCHY,MOVED,RUNNEXT,LOSTHAIRS,ELSEWHERE,MADEAT,AGEING,STRAIGHT,HOLES};
enum {HAIRS,HAIR,VOLUME,HOLDS,ORD,PACKING,CONT,ADDED,STEADY,OPENS,OWNCOIL,STYLE,TURNED,LUCK,CLOSED,TANGLES,HOOKED,HOOKSUM,HOOKMADE,WORN,WORNIN,SOUND,SOUNDIN,LINT,FRAYED,FRAYS,LATER,LATERWET,LATERGAIN,ROUGH,OIL,GEL,RESIDUE,CURLED,FLAT,GAP,DARK,MOULD,HUNG,JOINS,TINT,PLAIN,PIECES};
enum {FORCE=PIECES,WETFORCE,MESS,DEEP,KEEP,GAIN,OPEN,ROOM,RUBBED,STRONG,NIGHTS,RESTS,TIGHT,FREES,DAMPNIGHT,DAMPDAY,SOAKED,BYCURL,LASTS,TOUCHES,HOOKY,ALLPIECES}; // these last one day and are not kept
enum {WHO,GENERATION,TIP,ROOT,HAIRSPEED,BIRTH,OLD,PART,AGE,BROKEN,AGES,GONES};
// Of every hair, for its tip and then for its root end: how far it is on the way to its next winding, windings it has made.
enum {SUM,MADE,ENDS=4};
// A day: how far its water wets the hair (0 to 1), how the hair is twisted at its end (0 = not, else number of the way + 1), friction of hair on hair against the usual one, what the sun takes from hair that lies outside (as the exponent of e),
// hours after which a loc of 8 mm is dry again, share of grease and dirt that the wash takes out, how far damp air wets the hair, lime that hard water leaves (share of the weight of the hair), way from the skin over which the water fades (0 = it reaches all of the loc) [mm], how often hands and collars pull at the loc, how much lint there is and how fast dry strokes open a twist in the air of this day, all three against the usual, strokes.
// A stroke: how many, how hard, share of it that works in a coil, way along the hair over which it fades, is it one of the night, is the hair wet, how much it wears the outside of a loc against one that rubs over cotton at night, is it the loc's own weight that presses, how far it bends the loc, and the stretch of loc that it reaches, from the skin (the end 0 = all of it) [mm].
enum {WET,TWIST,SLICK,SUN,DRIES,SOAP,MIST,LIME,SEEPS,TUGS,DUST,EASES,STROKES,RUBS=0,PRESS,SLIDE,FADE,ATNIGHT,ISWET,WEARS,SWINGS,BENDS,BEGINS,REACHES,STROKE,DAYSIZE=STROKES+8*STROKE};
// A way of twisting: order, hair per mm of loc, share of the shortening in water that it keeps away, share of it that water opens, loc below the new growth that is twisted too [mm], combings that it equals for the loose hair,
// share of its flatness that a loc keeps, how far the loc is pulled through the same place and splits, gel and what never washes out that come with it, loc beside the skin that the tool leaves loose [mm], part of the squeeze that the rest of the loc keeps when it is drawn through its own root.
enum {TOORDER,TOCOIL,TOSTEADY,TOOPENS,TOREACH,TOCOMB,TOROUND,TOGAP,TOGEL,TOFILM,TOLEAVES,TOSQUEEZE,WAY};
/** One tangle. `a` = the hair that made it, with its kind (tip, root end, hook), the neighbouring loc it reaches into + 1, and in the last bit 1 when it is a knot; `b` = the hair it holds on to; `left` = how much more it stands before it slips; `x` = its place; `since` = age of the head at which it was there first.
 *  Only here: `na`, `nb` = the next tangle of each of the two hairs on the way to the skin, `pa`, `pb` = the one before; `ra`, `rb` = the how-manieth of its windings it is for each of them, from 0 at the tip on, less the `shift` of that hair; `piece`. The `left` of a hook counts from `enter` on, see `wornBy`. */
typedef struct {word a,b,left;float x,since;word na,nb,pa,pb;half ra,rb;word piece;} tangle;
/** A hair as it runs through its windings: drag from the tip end of the loc to its tip and to its root end, in quarters of a tangle; places of the knot that is nearest to its tip and of the one nearest to its root end (1e30 and -1e30 = it has none; the root end of a hair that stands in the skin is held as if by a knot beyond all others); its windings; what has to be added to `ra` or `rb` of each; is the order of its hooks lost? */
typedef struct {int tip,root;float first,last;half turns,shift;int mixed;} thread;
enum {BYTIP,BYROOT,HOOK};
#define nothing 0xffffffffu
#define hairBits 0xffffffu
#define kindOfTangle(t) ((t)->a>>24&3)
#define sideOfTangle(t) ((t)->a>>26&31)
#define isKnot(t) ((t)->a>>31) /* also 1 for an empty entry */
static const number piece=2;
static number *S,*H,*P,*F,*E,*B,*C,*G,*D;static int count,room,goneRoom,dayRoom,hairs,borders;
static tangle *T;static thread *threads;static int used;static word spare;
/** `enter` lays all hooks at the beginning of the list, then all windings up to the number `laid`, both in the order of their places, so that whoever wants those of a piece finds them together: they begin at `firstHook` and `firstTurn`. What gets free there stays empty. What is new comes behind them. */
static int laid;static word *firstHook,*firstTurn;
/** How much the hooks of each piece have borne since `enter`, and what the weakest of them bears from there on. Both count round and round, so only the difference says something. `dueOf` = what a day takes, where that is too much for it. */
static word *wornBy,*leastOf,*dueOf;
static number *carry,*twist,*drag;static word *headOf,*tailOf,*strokes,*grips4;static int *numberOf,*acrossOf,*lastOf,*olderOf;static number *freeTo,*limitOf;static void *packed;
#define hole(name) (H+(name)*count)
#define part(name) (P+(name)*room)
#define fell(name) (F+(name)*goneRoom)
#define end(name,which) (E+((name)+2*(which))*hairs)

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
/** Natural logarithm for x above 0, as in mathx.js (fdlibm). */
static number ln(number x){
 union {number value;big bits;} v;v.value=x;int k=(int)(v.bits>>52)-1023;word high=(word)(v.bits>>32)&0xfffff;const word i=(high+0x95f64)&0x100000;v.bits=(v.bits&0xffffffffull)|(big)(high|(i^0x3ff00000))<<32;k+=(int)(i>>20);
 const number f=v.value-1,s=f/(2+f),z=s*s,w=z*z,h=.5*f*f,R=w*(3.999999999940941908e-01+w*(2.222219843214978396e-01+w*1.531383769920937332e-01))+z*(6.666666666666735130e-01+w*(2.857142874366239149e-01+w*(1.818357216161805012e-01+w*1.479819860511658591e-01)));
 return k*6.93147180369123816490e-01-((h-(s*(h+R)+k*1.90821492927058770002e-10))-f);
}
/** Draws for one winding or hook: numbers from MADE x DRAWS on. */
enum {LIMIT,PLACE,KNOTTED,STANDS,GRIPPED,WITH,PARTNER=16,WHOSE=208,DRAWS=256};
/** A number that belongs to a question, the same hash as `draw` in random.js: one purpose for all that is drawn about tangles. */
static inline word mix(word h,word k){k*=0xcc9e2d51u;k=(k<<15|k>>17)*0x1b873593u;h^=k;return (h<<13|h>>19)*5u+0xe6546b64u;}
enum {TANGLEDRAWS=46};
static word drawn(word who,word which,word when){word h=mix(mix(mix(mix((word)(long long)S[SEED],TANGLEDRAWS),who),which),when)^16u;h=(h^h>>16)*0x85ebca6bu;h=(h^h>>13)*0xc2b2ae35u;return h^h>>16;}
static number chance(word who,word which,word when){return (drawn(who,which,when)+.5)/4294967296.;}

/** A border to another loc: side of the section, from where to where it reaches along it [mm], hairs of the other loc against those of this one. */
enum {SIDE,START,STOP,MANY,BORDER};
/** Makes sure that the memory reaches up to this byte. */
static void upTo(unsigned long byte){const unsigned long have=(unsigned long)__builtin_wasm_memory_size(0)<<16;if(byte>have)__builtin_wasm_memory_grow(0,((byte-have)>>16)+1+(have>>20));}
/** Shares the memory: arrays for `c` holes, `r` pieces, `g` fallen hairs, `d` days, `b` borders to other locs and a map of `m` cells. The tangles come last, because nobody knows how many there will be; room for `n` of them is there. */
void export(place)(int c,int r,int g,int d,int b,int m,int n){
 count=c;room=r;goneRoom=g;dayRoom=d;hairs=c+g;borders=b;number *p=(number *)(((unsigned long)&__heap_base+15)&~15ul);
 S=p;p+=SETTINGS;H=p;p+=HOLES*c;P=p;p+=ALLPIECES*r;F=p;p+=GONES*g;E=p;p+=ENDS*hairs;B=p;p+=BORDER*b;C=p;p+=m;G=p;p+=d+2;D=p;p+=DAYSIZE*d;
 freeTo=p;p+=2*hairs;limitOf=p;p+=2*hairs;headOf=(word *)p;tailOf=headOf+2*hairs;numberOf=(int *)(tailOf+2*hairs);acrossOf=numberOf+hairs;lastOf=acrossOf+hairs;olderOf=lastOf+c;strokes=(word *)(olderOf+g);grips4=strokes+2*r;wornBy=grips4+r;leastOf=wornBy+r;dueOf=leastOf+r;firstHook=dueOf+r;firstTurn=firstHook+r+1;threads=(thread *)(firstTurn+r+1);carry=(number *)(((unsigned long)(threads+hairs)+15)&~15ul);twist=carry+r+1;drag=twist+r+1;T=(tangle *)(((unsigned long)(drag+r)+15)&~15ul);
 upTo((unsigned long)(T+n+1));
}
int export(where)(int list){void *a[]={S,H,P,F,E,B,C,G,D,T,packed,part(STRONG)};return (int)(unsigned long)a[list];}

static int pieceOf(number x){const int i=whole(x/piece+1e-12)-(int)S[FROM],n=(int)S[SIZE];return i<0?0:i>=n?n-1:i;}
/** Volume of the first `mm` of a hair against its full cross section [mm]. A hair is thin at the tip it was born with: thickness .4 + .6 smooth(mm / own), as in
 *  fibre.js. This is the exact sum of its square, so that what is taken out of the books is what was laid in, in steps of any size. */
static number filled(number mm,number own){const number u=mm<=0?0:mm>=own?1:mm/own,u2=u*u,u3=u2*u;return own*(.16*u+.48*(u3-u2*u2/2)+.36*u2*u3*(1.8-2*u+u2*4/7))+(mm>own?mm-own:0);}
/** The same sum with each place weighted by its distance from the tip [mm2]. */
static number weighted(number mm,number own){const number u=mm<=0?0:mm>=own?1:mm/own,u2=u*u,u4=u2*u2;return own*own*(.08*u2+u4*(.36-.192*u+.54*u2-u2*u*4.32/7+.18*u4))+(mm>own?(mm*mm-own*own)/2:0);}
/** Lays hair of hole k from place a to b into the pieces, `sign` -1 takes it out. `made` = hair that it had made when the place a left the skin [mm].
 *  Its section there: small at the tip that it was born with, see `filled`, and less and less towards the end of its growing time, 1 - THINS x q where a share q = made x `ageing` of it was over. The measured section is the mean over that time. Hair from outside has no `ageing` and the same section everywhere. */
static void lay(int k,number a,number b,number speed,number sign,number made,number ageing){
 number *hairs=part(HAIRS),*hair=part(HAIR),*volume=part(VOLUME),*plain=part(PLAIN);const number straight=hole(STRAIGHT)[k],thins=S[THINS]*ageing,area=hole(AREA)[k]/(ageing>0?1-S[THINS]/2:1),own=ageing>0?most(1e-6,S[NEWHAIR]):-1e300;
 for(number x=a;x<b-1e-12;){
  const int i=whole(x/piece+1e-12),j=i-(int)S[FROM];const number end=least(b,(i+1)*piece),l=(end-x)*speed,m=made+(x-a)*speed;
  const number mm=m<own?filled(m+l,own)-filled(m,own)-thins*(weighted(m+l,own)-weighted(m,own)):l*(1-thins*(m+l/2));
  hairs[j]+=sign*(end-x)/piece;hair[j]+=sign*l;volume[j]+=sign*area*mm;if(straight>0)plain[j]+=sign*straight*area*mm;x=end;
  if(sign<0&&hairs[j]<1e-9)hairs[j]=hair[j]=volume[j]=plain[j]=0; // empty: what is left of the sums is rounding, and everything that is counted for each hair would divide by it
 }
}
static int isOld(int k){return hole(GEN)[k]==0&&hole(FIRST)[k]>0;}
static int stoodOnDay0(int k){return isOld(k)&&hole(BORN)[k]<0;}
/** How the present hair of hole k was on day 0: 0 = not there yet, 1 = with a cut or broken end, 2 = with the thin tip it was born with. */
static int kindOf(int k){return stoodOnDay0(k)?1+(hole(NATURAL)[k]>0):0;}
/** Growth at which the present hair of hole k was born. For a hair that stood on the head on day 0 it is 0, or as much as its place has gone along with the skin since it rests (`MOVED`, see `hang`). */
static number bornOf(int k){return stoodOnDay0(k)?hole(MOVED)[k]:most(0,hole(BORNAT)[k]);}
/** Hair that a hair of hole k had made at the growth `born` [mm]: nothing when it was born then, more when it grew before day 0. What stood on day 0 (below the run and `born`) counts 1 mm of hair for each mm. `old` as in `kindOf`. */
static number madeOf(int k,int old,int generation){return old||generation==0?hole(MADEAT)[k]:0;}
/** Is the present hair of hole k as thick as it gets where it leaves the skin at the growth b? */
static int isFull(int k,number b){return madeOf(k,0,(int)hole(GEN)[k])+hole(SPEED)[k]*(b-bornOf(k))>=S[NEWHAIR];}
/** Hair that the present hair of hole k made between the growth a and b of today. */
static void grow(int k,number a,number b){
 if(hole(GEN)[k]<0)return;
 const number from=most(a,hole(BORNAT)[k]),to=least(b,hole(STOPAT)[k]);if(!(to>from))return;
 const number s=hole(SPEED)[k],r=hole(RUN)[k];lay(k,from+r,to+r,s,1,madeOf(k,0,(int)hole(GEN)[k])+s*(from-bornOf(k)),hole(AGEING)[k]);
}
/** Place of the tip of the hair of hole k: where it was born, how long it was on day 0, or where it was cut last. */
static number tipOf(int k){return most((stoodOnDay0(k)?-hole(FIRST)[k]:0)+bornOf(k)+hole(RUN)[k],hole(CUTAT)[k]);}
/** Hair h between two places goes into the pieces, or with `sign` -1 out of them. Gives its length [mm]. */
static number between(int h,number from,number to,number sign){
 const int q=h-count,stands=h<count,k=stands?h:(int)fell(WHO)[q],old=stands?kindOf(k):(int)fell(OLD)[q];
 const number speed=stands?hole(SPEED)[k]:fell(HAIRSPEED)[q],r=hole(RUN)[k]+(stands?bornOf(k):fell(BIRTH)[q]),made=madeOf(k,old,(int)(stands?hole(GEN)[k]:fell(GENERATION)[q])),ageing=stands?hole(AGEING)[k]:fell(AGES)[q];number mm=0;
 if(old&&from<r){const number end=least(to,r);if(end>from){lay(k,from,end,1,sign,made-(r-from),ageing);mm+=end-from;}}
 const number a=most(from,r);if(to>a){lay(k,a,to,speed,sign,made+speed*(a-r),ageing);mm+=speed*(to-a);}
 return mm;
}
static number away(int h,number from,number to){return between(h,from,to,-1);}
/** Place where the hair of hole k leaves the skin today, or where its root end is when it has stopped. */
static number rootOf(int k){return most((hole(STOPS)[k]<=0?hole(MOVED)[k]:least(hole(STOPAT)[k],S[SKIN]))+hole(RUN)[k],tipOf(k));}
/** A hair that rests keeps its place in the loc while the loc grows on: its root stands in the skin, so the hair between its last hold and the skin is drawn out. When nothing holds it any more it hangs from its root like every other loose hair: all of it goes along with the skin. */
static void hang(int k){
 if(hole(OUT)[k]>0||hole(GEN)[k]<0||hole(BORN)[k]>S[DAY]||numberOf[k]>0)return;
 const number tip=tipOf(k),root=rootOf(k),far=S[SKIN]+hole(RUN)[k]-root;if(!(far>1e-9))return;
 between(k,tip,root,-1);hole(MOVED)[k]+=far;hole(BORNAT)[k]+=far;hole(STOPAT)[k]+=far;if(hole(CUTAT)[k]>-1e17)hole(CUTAT)[k]+=far;between(k,tip+far,root+far,1);
}
/** The same for a hair that is too short to reach from its place in the loc to the skin, even drawn straight: a stub, or stubble. */
static void reachSkin(int k){
 if(hole(OUT)[k]>0||hole(GEN)[k]<0||hole(STOPS)[k]>S[DAY]||numberOf[k]>0)return;
 const number tip=tipOf(k),root=rootOf(k),r=hole(RUN)[k],b=r+bornOf(k),mm=(stoodOnDay0(k)?most(0,least(root,b)-tip):0)+hole(SPEED)[k]*most(0,root-most(tip,stoodOnDay0(k)?b:tip));
 number way=0;for(int i=pieceOf(tip-r),n=pieceOf(S[SKIN]);i<=n&&way<=mm;i++)way+=(least(S[SKIN]+1e-9,((int)S[FROM]+i+1)*piece)-most(tip-r,((int)S[FROM]+i)*piece))/part(CONT)[i];
 if(way>mm)hang(k);
}

/** Hair of another curl than that of the study. `curl` = its curvature against the curvature of that hair, 1 = the same; `curlAt` is the share of it that the hair of a piece has. For every piece:
 *  `BYCURL`: force that a winding and a mm of drag hold. A looser coil presses less against what it goes round; of straight hair the share `CURLLEAST` is left. The holds for each mm of hair, which say how dense and how firm a piece gets and whether it is called loose or locked, are counted with it: a tangle that gives way at half the force is half a hold.
 *  `LASTS`: how well that stands up to strokes. They pull at a hair through the coils of its neighbours, and a coil is a spring whose stiffness goes with the square of its curvature, so what moves looser hair is weaker by more than what holds it.
 *  `TOUCHES`: how many places of a hair touch others in hair of the same density. As long as there are coils it is the same number; straight hairs run side by side and touch the share `CURLTOUCH`.
 *  `HOOKY`: how often two coils hook into each other (exponent `CURLHOOKS`). */
typedef struct {number holds,lasts,touches,hooks;} byCurl;
static byCurl curlOf(number q){
 if(q==1)return (byCurl){1,1,1,1};
 const number l=q>0?ln(q):0,holds=S[CURLLEAST]+(1-S[CURLLEAST])*(q>0?power(S[CURLDRAG]*l):0);return (byCurl){holds,holds/(S[CURLLEAST]+(1-S[CURLLEAST])*(q>0?power(S[CURLLASTS]*l):0)),least(1,S[CURLTOUCH]+(1-S[CURLTOUCH])*2*q),q>0?power(S[CURLHOOKS]*l):0};
}
/** How curly the hair of piece i is, against the coil that the hair of this head has by nature: what heat and relaxers have left of it, less the share of hair that never had any. */
static inline number curlAt(int i){const number left=part(CURLED)[i],plain=part(PLAIN)[i],all=part(VOLUME)[i];return plain>0&&all>0?left*(1-least(1,plain/all)):left;}
static void curls(int n){
 const number own=S[CURLY];number *holds=part(BYCURL),*lasts=part(LASTS),*touches=part(TOUCHES),*hooky=part(HOOKY);const byCurl mine=curlOf(own);
 each(i,n){const number q=curlAt(i);const byCurl c=q==1?mine:curlOf(own*q);holds[i]=c.holds;lasts[i]=c.lasts;touches[i]=c.touches;hooky[i]=c.hooks;}
}

/** What holds a hair back although nothing is wound round it, added up from the tip end of the loc to every piece and counted in tangles that would hold as well.
 *  `carry`: to draw a hair out, its coils have to pass those of its neighbours, and the denser the hair lies the harder that is: `drag` tangles for each mm, `DRAG` at the packing `DRAGAT`.
 *  Hairs that lie side by side in a coil or twist have no coils that others have to pass. Only the hair that has left the strands drags: its share is 1 - order^2 (3 - 2 order), few leave at first, then many at once, as a twist opens (the same share as in shape.js). Those side by side are held by the grip of the twist alone, `TWISTHOLDS` for each mm.
 *  `twist`: that grip by itself. A loose end that lies in a twist is carried by its neighbours and cannot go round anything.
 *  `TIGHT`: friction of the hair of a piece against healthy, clean hair: what bleach or a relaxer made rough, less what grease (`OILS`) and a film of old product (`FILMS`) take away.
 *  `forces` = 1: counted in tangles that take as much force to open as those of the hair of the study, so looser coils count less (`BYCURL`; the grip of a twist does not ask for coils). 0: counted for the strokes of a day, see `LASTS`. */
static void holding(int forces){
 number a=0,b=0;const int n=(int)S[SIZE];const number *order=part(ORD),*packing=part(PACKING),*rough=part(ROUGH),*oil=part(OIL),*film=part(RESIDUE),*curl=part(forces?BYCURL:LASTS);number *tight=part(TIGHT);
 if(forces)curls(n);each(i,n){
  const number o=most(0,least(1,order[i])),bare=rough[i]*(1-S[OILS]*oil[i])*(1-S[FILMS]*film[i]/(film[i]+S[FILMAT])),t=bare*curl[i],grip=S[TWISTHOLDS]*o,d=t*S[DRAG]*power(S[DRAGPOWER]*ln(most(1e-6,(1-o*o*(3-2*o))*packing[i])/S[DRAGAT]))+bare*grip;
  tight[i]=t;drag[i]=d;carry[i]=a;twist[i]=b;a+=d*piece;b+=grip*piece;
 }
 carry[n]=a;twist[n]=b;
}
static number along(const number *sum,number x){const int i=pieceOf(x);return sum[i]+(sum[i+1]-sum[i])*most(0,least(1,x/piece-((int)S[FROM]+i)));}
#define carried(x) along(carry,x)
/** Tangles that hold as well as one hook at piece i: two coils come apart sideways, and the coils around them are in the way. */
static number hookHolds(int i){return part(TIGHT)[i]+S[HOOKHOLDS]*(S[DRAG]>0?drag[i]/S[DRAG]:1);}

// ---- hairs by number: 0 to count - 1 = the hair that stands in this hole, count + q = the fallen hair q of the list
static int holeOf(int h){return h<count?h:(int)fell(WHO)[h-count];}
static number tipAt(int h){return h<count?tipOf(h):fell(TIP)[h-count];}
static number rootAt(int h){return h<count?rootOf(h):fell(ROOT)[h-count];}
static word nameOf(int h){return (word)(long long)hole(NAME)[holeOf(h)];}
/** Parts of a hair that stands are numbered 0, 1, 2 and so on, as often as it breaks. When a fallen one breaks, its inner part gets a number from here on, a new one for each break in this loc. */
enum {PARTS=1000};
/** Which row of draws belongs to a loose end: generation of the hair, part that it is after it broke, tip or root end. */
static word rowOf(int h,int which){const number g=h<count?hole(GEN)[h]:fell(GENERATION)[h-count],p=h<count?hole(BREAKS)[h]:fell(PART)[h-count];return (word)((int)g+1)*64u+(p<PARTS?(word)least(p,15)*4u:(word)(p-PARTS+1)*0x9e3779b1u)+(word)which;}
static number firstLimit(int h,int which){return -ln(chance(nameOf(h),rowOf(h,which),(word)end(MADE,which)[h]*DRAWS));}
/** A new loose end: it has no windings yet. */
static void newEnd(int h,int which){end(SUM,which)[h]=end(MADE,which)[h]=0;limitOf[2*h+which]=firstLimit(h,which);}

static inline int isFirst(const tangle *t,int h){return (int)(t->a&hairBits)==h;}
static inline word *nextOf(tangle *t,int h){return isFirst(t,h)?&t->na:&t->nb;}
static inline word *lastBefore(tangle *t,int h){return isFirst(t,h)?&t->pa:&t->pb;}
/** What holds a hair lies in two lists: its windings (`headOf[2h]`), which decide how it slides, always from its tip to its root end, and its hooks (`headOf[2h+1]`), of which an old loc has many times more. */
static inline int isHook(const tangle *t){return kindOfTangle(t)==HOOK;}
static int isAfter(word j,word k){const tangle *p=T+j,*q=T+k;return p->x!=q->x?p->x>q->x:p->a!=q->a?p->a>q->a:p->b>q->b;}
/** Lays the hooks of hair h in the order of their places too. A new one is just hung behind the others: an old hair has a hundred of them, and hardly anything asks for their order. */
static void inOrder(int h){
 if(!threads[h].mixed)return;
 threads[h].mixed=0;word *on=(word *)(T+used),before=nothing;int m=0;upTo((unsigned long)(on+numberOf[h]+1));for(word j=headOf[2*h+1];j!=nothing;j=*nextOf(T+j,h))on[m++]=j;
 static const int gaps[]={57,23,10,4,1};each(g,5)for(int s=gaps[g],j=s;j<m;j++){const word x=on[j];int q=j;while(q>=s&&isAfter(on[q-s],x)){on[q]=on[q-s];q-=s;}on[q]=x;}
 each(q,m){*lastBefore(T+on[q],h)=before;*(before==nothing?headOf+2*h+1:nextOf(T+before,h))=on[q];before=on[q];}
 if(before!=nothing)*nextOf(T+before,h)=nothing;tailOf[2*h+1]=before;
}
/** The next one of both lists together. `at` = where each of them is. */
static inline word nextOn(int h,word *at){const word a=at[0],b=at[1];const int w=a==nothing||(b!=nothing&&T[b].x<T[a].x);const word j=at[w];if(j!=nothing)at[w]=*nextOf(T+j,h);return j;}
/** Goes through all that holds hair h, in the order of the places. What was passed already can be taken out on the way. */
#define eachOn(h,j) for(word on_[2]={headOf[2*(h)],(inOrder(h),headOf[2*(h)+1])},j;(j=nextOn(h,on_))!=nothing;)
/** Goes through its windings alone. */
#define eachTurn(h,j) for(word j=headOf[2*(h)];j!=nothing;j=*nextOf(T+j,h))
/** A hair without windings. */
static inline thread bareThread(int h){return (thread){0,0,1e30f,h<count?1e30f:-1e30f,0,0,0};}
static inline half *rowOn(tangle *t,int h){return isFirst(t,h)?&t->ra:&t->rb;}
/** The how-manieth winding of hair h it is, from 0 at its tip on. */
static inline int placeIn(tangle *t,int h){return (half)(*rowOn(t,h)+threads[h].shift);}
/** Windings that lie beyond one at the place x with the number r in its row, towards the tip of the hair and towards its root end. They are counted up to 254; 255 = the hair is held there, so it does not slide out on that side. */
static inline word tipsBeyond(const thread *s,half r,float x){const int n=(half)(r+s->shift);return x>s->first?255:n<254?n:254;}
static inline word rootsBeyond(const thread *s,half r,float x){const int n=s->turns-1-(half)(r+s->shift);return x<s->last?255:n<254?n:254;}
/** Counts the windings of a hair again, from its tip to its root, looks where its knots are, and how far its loose ends are free: up to the first winding, whichever of the two hairs made it. An end with a knot does not slide through what lies behind the knot. Hooks do not count: they come undone when the hair is pulled straight. */
static void rank(int h){
 thread *s=threads+h;const int loose=h>=count;s->turns=s->shift=0;s->first=1e30f;s->last=loose?-1e30f:1e30f;
 eachTurn(h,j){tangle *t=T+j;*rowOn(t,h)=s->turns++;if(isKnot(t)){if(s->first==1e30f)s->first=t->x;if(loose)s->last=t->x;}}
 freeTo[2*h]=headOf[2*h]==nothing?1e300:T[headOf[2*h]].x;freeTo[2*h+1]=tailOf[2*h]==nothing?-1e300:T[tailOf[2*h]].x;
}
/** The last winding of hair h before the place x as seen from its tip, `nothing` when there is none. It looks from the end of the hair that is nearer. */
static word placeBefore(int h,float x){
 word j=headOf[2*h];const word root=tailOf[2*h];if(j==nothing||!(T[j].x<x))return nothing;if(T[root].x<x)return root;
 if(x-T[j].x<T[root].x-x){for(;;){const word n=*nextOf(T+j,h);if(!(T[n].x<x))return j;j=n;}}
 for(j=root;!(T[j].x<x);)j=*lastBefore(T+j,h);
 return j;
}
/** One winding more (1) or less (-1) between p and n on hair h, with `at` others before it. All behind it move on by one. Either they get another number, or all get it through the `shift` and those before it get the old one back: whichever are fewer. An end winds and slips at its end, so it is nearly always one of a few. */
static void moveOn(int h,word p,word n,int at,int more){
 thread *s=threads+h;if(more<0)s->turns--;
 if(2*at<=s->turns){s->shift+=more;for(word j=p;j!=nothing;j=*lastBefore(T+j,h))*rowOn(T+j,h)-=more;}
 else for(word j=n;j!=nothing;j=*nextOf(T+j,h))*rowOn(T+j,h)+=more;
 if(more>0)s->turns++;
}
/** Lays the tangle j into one of the two lists of hair h: a winding behind p, as `placeBefore` gives it, a hook behind all others. */
static void link(word j,int h,word p){
 tangle *t=T+j;const int hooks=isHook(t),l=2*h+hooks;if(hooks){p=tailOf[l];threads[h].mixed|=p!=nothing&&!(T[p].x<t->x);}
 word *to=p==nothing?headOf+l:nextOf(T+p,h);const word n=*to;
 *nextOf(t,h)=n;*lastBefore(t,h)=p;*to=j;*(n==nothing?tailOf+l:lastBefore(T+n,h))=j;numberOf[h]++;
 if(hooks)return;
 thread *s=threads+h;const int at=p==nothing?0:placeIn(T+p,h)+1;moveOn(h,p,n,at,1);*rowOn(t,h)=(half)(at-s->shift);
 if(isKnot(t)){if(t->x<s->first)s->first=t->x;if(t->x>s->last)s->last=t->x;}
 freeTo[2*h]=least(freeTo[2*h],t->x);freeTo[2*h+1]=most(freeTo[2*h+1],t->x);
}
static void unlink(word j,int h){
 tangle *t=T+j;const word n=*nextOf(t,h),p=*lastBefore(t,h);const int hooks=isHook(t),l=2*h+hooks;
 *(p==nothing?headOf+l:nextOf(T+p,h))=n;*(n==nothing?tailOf+l:lastBefore(T+n,h))=p;numberOf[h]--;if(hooks)return;
 if(isKnot(t)){rank(h);return;}
 moveOn(h,p,n,placeIn(t,h),-1);if(p==nothing)freeTo[2*h]=n==nothing?1e300:T[n].x;if(n==nothing)freeTo[2*h+1]=p==nothing?-1e300:T[p].x;
}
/** Is the winding of hair h behind p at exactly this place? No hair has two windings at one place, so their order is always clear. */
static inline int takenAt(int h,word p,float x){const word n=p==nothing?headOf[2*h]:*nextOf(T+p,h);return n!=nothing&&T[n].x==x;}
/** Takes a tangle out of the list. */
static void untie(word j){tangle *t=T+j;const int a=(int)(t->a&hairBits),b=(int)t->b;unlink(j,a);unlink(j,b);part(TANGLES)[t->piece]-=1;part(HOOKED)[t->piece]-=kindOfTangle(t)==HOOK;acrossOf[a]-=sideOfTangle(t)>0;t->a=nothing;if((int)j>=laid){t->na=spare;spare=j;}}
/** Hair a has the number b from now on. */
static void rename(int a,int b){
 each(w,2){for(word j=headOf[2*a+w];j!=nothing;){tangle *t=T+j;const word n=*nextOf(t,a);if(isFirst(t,a))t->a=(t->a&~hairBits)|(word)b;else t->b=(word)b;j=n;}headOf[2*b+w]=headOf[2*a+w];tailOf[2*b+w]=tailOf[2*a+w];headOf[2*a+w]=tailOf[2*a+w]=nothing;}
 numberOf[b]=numberOf[a];acrossOf[b]=acrossOf[a];threads[b]=threads[a];threads[a]=bareThread(a);each(f,ENDS)E[f*hairs+b]=E[f*hairs+a];each(w,2){freeTo[2*b+w]=freeTo[2*a+w];limitOf[2*b+w]=limitOf[2*a+w];}numberOf[a]=acrossOf[a]=0;freeTo[2*a]=1e300;freeTo[2*a+1]=-1e300;
}
/** The hair of hole k that lies at the place x. A hole makes one hair after the other, so there is never more than one. */
static word hairAt(int k,number x){
 if(!(hole(OUT)[k]>0)&&hole(GEN)[k]>=0&&x>=tipOf(k))return x<rootOf(k)?(word)k:nothing;
 for(int q=lastOf[k];q>=0;q=olderOf[q])if(x>=fell(TIP)[q]&&x<fell(ROOT)[q])return (word)(count+q);
 return nothing;
}
/** Brings a point beyond the border of the section back into it, as in a mirror. Gives the number of the loc + 1 whose hair stands there, 0 when there is none. */
static word mirror(number *x,number *y){
 const number W=S[BROAD]/2,L=S[LONG]/2,dx=(*x<0?-*x:*x)-W,dy=(*y<0?-*y:*y)-L;word to=0;if(!(dx>0||dy>0))return 0;
 const int side=dx>dy?*x>0:2+(*y>0);const number t=side<2?*y:*x;each(e,borders)if((int)B[BORDER*e+SIDE]==side&&t>=B[BORDER*e+START]&&t<B[BORDER*e+STOP]){to=(word)e+1;break;}
 for(int n=0;n<9&&(*x>W||*x<-W);n++)*x=(*x>W?2*W:-2*W)-*x;for(int n=0;n<9&&(*y>L||*y<-L);n++)*y=(*y>L?2*L:-2*L)-*y;
 *x=most(-W,least(W,*x));*y=most(-L,least(L,*y));return to;
}
/** One of the holes near a point of the section, by the chance r; -1 = none, ask again with another point. Each hole comes as often as any other at its distance, also where many stand close together. The map of the holes comes from `cellsOf` in roots.js: n x n cells, most holes in a cell, where the list of each cell begins, holes cell by cell. */
static int nearby(number x,number y,word r){
 const int n=(int)C[0],i=whole((x/S[BROAD]+.5)*n),j=whole((y/S[LONG]+.5)*n),cell=n*(j<0?0:j>=n?n-1:j)+(i<0?0:i>=n?n-1:i),from=(int)C[2+cell],many=(int)C[3+cell]-from,which=(int)((r+.5)/4294967296.*C[1]);
 return which<many?(int)C[3+n*n+from+which]:-1;
}
/** Hair a is wound round another one at the place x. Which one it finds there is chance: partners get fewer with the distance r as e^(-r / reach). Near the border of the section the partner may belong to the next loc. Then it gets the number of that loc, and a hair of this loc that stands
 *  where the mirror image of the partner is takes its place in the books: just as many hairs of the next loc wind round hairs of this one. In a loc hairs lie closer than on the scalp, so there the same reach takes in more of them. Hair that no hand has gathered stands over its own holes until it has drawn itself together.
 *  Where somebody made one loc out of two (`JOINS`), the hairs of both lie in one body, so the partner belongs to either of them as often as it has hairs.
 *  What stood on the head on day 0 was put into its own loc, and so was what a hand has gathered since (`CLOSED`): it holds on to hairs of its own loc alone.
 *  `who`, `row`, `c` say which draws belong to it. */
/** A hook of piece i bears so much more from now on. */
static inline void hangs(word i,word left){if(left<leastOf[i]-wornBy[i])leastOf[i]=wornBy[i]+left;}
/** Neighbour + 1 into whose hair a hook draws the hair, while it does; 0 = into this loc. */
static word into;
static void tie(int a,word kind,number x,word who,word row,word c){
 const int ka=holeOf(a),i=pieceOf(x);const number area=part(VOLUME)[i]*part(CONT)[i]/(part(PACKING)[i]*piece),reach=S[REACHTIPS+kind],left=x-hole(RUN)[ka];
 const long long closed=left<0?-1:(long long)part(CLOSED)[pieceOf(left)];const number thinner=closed?area>0?S[BROAD]*S[LONG]/area:1:part(PACKING)[i]/S[PACKLOOSE],closer=thinner>1?__builtin_sqrt(thinner):1;word b=nothing,side=0;number px=0,py=0;
 const word one=(word)part(JOINS)[i];if(one||into){
  number all=1,u=0;side=into;if(!into){each(e,borders)if(one>>e&1)all+=B[BORDER*e+MANY];u=chance(who,row,c+WITH)*all-1;}
  if(u>=0){if(!into)each(e,borders)if(one>>e&1){side=(word)e+1;if(u<B[BORDER*e+MANY])break;u-=B[BORDER*e+MANY];}for(word t=0;t<48&&b==nothing;t++){const int k=(int)(drawn(who,row,c+PARTNER+3*t)%(word)count);if(k!=ka)b=hairAt(k,x);}if(b==nothing)side=0;}
 }
 for(word t=0;t<64&&b==nothing;t++){
  const word r=drawn(who,row,c+PARTNER+3*t),s=drawn(who,row,c+PARTNER+1+3*t);number dx=((s>>16)+.5)/32768-1,dy=((s&65535)+.5)/32768-1;const number d=dx*dx+dy*dy;if(d>1)continue;
  const number far=-reach*ln(((r>>16)+.5)/65536*(((r&65535)+.5)/65536))/__builtin_sqrt(d);dx*=far*hole(STRETCHX)[ka];dy*=far*hole(STRETCHY)[ka];px=hole(ACROSS)[ka]+dx;py=hole(ALONG)[ka]+dy;side=mirror(&px,&py);if(side&&closed>>(side-1)&1)side=0;
  if(!side){px=hole(ACROSS)[ka]+closer*dx;py=hole(ALONG)[ka]+closer*dy;mirror(&px,&py);}
  const int k=nearby(px,py,drawn(who,row,c+PARTNER+2+3*t));if(k>=0&&k!=ka)b=hairAt(k,x);
 }
 if(b==nothing){ // few hairs are left here: the nearest of them
  number best=1e300;each(k,count){const number dx=hole(ACROSS)[k]-px,dy=hole(ALONG)[k]-py,d=dx*dx+dy*dy;if(k!=ka&&d<best){const word q=hairAt(k,x);if(q!=nothing){best=d;b=q;}}}
  if(b==nothing)return;
 }
 word j=spare;if(j==nothing){j=(word)used++;upTo((unsigned long)(T+used+1));}else spare=T[j].na;
 union {float value;word bits;} at;at.value=(float)x;const int hooks=kind==HOOK;word behind[2]={nothing,nothing};
 while(!hooks){int there=0;each(w,2){const int h=w?(int)b:a;behind[w]=placeBefore(h,at.value);there|=takenAt(h,behind[w],at.value);}if(!there)break;at.bits+=at.value<0?-1:1;}
 // A few windings of loose ends pull themselves into a knot, which does not open again.
 const word knot=kind<HOOK&&chance(who,row,c+KNOTTED)<S[KNOTS];const number stands=-ln(chance(who,row,c+STANDS))*134217728.;
 T[j]=(tangle){(word)a|kind<<24|side<<26|knot<<31,b,stands<1?1:(word)stands,at.value,(float)S[SINCE],nothing,nothing,nothing,nothing,0,0,(word)pieceOf(at.value)};
 link(j,a,behind[0]);link(j,(int)b,behind[1]);const word p=T[j].piece;part(TANGLES)[p]+=1;part(HOOKED)[p]+=hooks;acrossOf[a]+=side>0;if(hooks){hangs(p,T[j].left);T[j].left+=wornBy[p];}
}

/** The hair of hole k comes out of the skin. Its root end is loose in the loc from now on; what holds it, holds it under its new number. */
static void falls(int k){
 const int q=(int)S[FALLEN]++,old=kindOf(k);const number r=hole(RUN)[k],root=hole(STOPS)[k]<=0?hole(MOVED)[k]:hole(STOPAT)[k],born=bornOf(k);
 fell(WHO)[q]=k;fell(GENERATION)[q]=hole(GEN)[k];fell(TIP)[q]=tipOf(k);fell(ROOT)[q]=most(root+r,fell(TIP)[q]);fell(HAIRSPEED)[q]=hole(SPEED)[k];fell(BIRTH)[q]=born;fell(OLD)[q]=old;fell(PART)[q]=hole(BREAKS)[k];fell(AGE)[q]=fell(BROKEN)[q]=0;fell(AGES)[q]=hole(AGEING)[k];
 hole(OUT)[k]=1;olderOf[q]=lastOf[k];lastOf[k]=q;rename(k,count+q);newEnd(count+q,1);rank(count+q);
}
/** The hair of hole k as it stands on day 0, from its tip to the skin; `cut` = its tip was cut. */
void export(first)(int k,int cut){const number l=hole(FIRST)[k],r=hole(RUN)[k];hole(NATURAL)[k]=!cut;lay(k,r-l,r,1,1,hole(MADEAT)[k]-l,hole(AGEING)[k]);newEnd(k,0);}
/** Last day of the hair of hole k before its hole gets the next one. */
void export(last)(int k){const int d=(int)(S[DAY]-S[G0]);if(!(hole(OUT)[k]>0)&&hole(GEN)[k]>=0)falls(k);grow(k,G[d],G[d+1]);hole(FULL)[k]=hole(BREAKS)[k]=hole(MOVED)[k]=0;hole(CUTAT)[k]=-1e18;
 // After new parts the next hair of this hole goes another way over the scalp. What lies in the loc stays where it is.
 const number turn=hole(RUN)[k]-hole(RUNNEXT)[k];if(turn!=0){for(int q=lastOf[k];q>=0;q=olderOf[q])fell(BIRTH)[q]+=turn;hole(RUN)[k]=hole(RUNNEXT)[k];}
}
/** Lays all hairs into the pieces once more, after this loc has taken them over from locs of an earlier parting, and counts what holds them (regroup.js). */
void export(relay)(void){
 number *inPiece=part(HAIRS),*hair=part(HAIR),*volume=part(VOLUME),*holds=part(HOLDS);each(i,room)inPiece[i]=hair[i]=volume[i]=part(PLAIN)[i]=0;
 each(k,count)if(!(hole(OUT)[k]>0)&&hole(GEN)[k]>=0&&hole(BORN)[k]<=S[DAY])between(k,tipOf(k),rootOf(k),1);
 each(q,(int)S[FALLEN])between(count+q,fell(TIP)[q],fell(ROOT)[q],1);
 curls((int)S[SIZE]);each(i,(int)S[SIZE])holds[i]=hair[i]>0?2*part(TANGLES)[i]/hair[i]*part(BYCURL)[i]:0;
}

/** Takes hair h out of all its tangles from one place to another. */
static void loosen(int h,number from,number to){
 each(w,2)for(word j=headOf[2*h+w];j!=nothing;){tangle *t=T+j;const word n=*nextOf(t,h);if(t->x>=from&&t->x<=to)untie(j);j=n;}
}
/** One hair less: the fallen hair q of hole k comes out of this loc or is cut off whole. The outer part of a hair that broke is no hair of its own. */
static void lose(int k,int q){const number one=!(fell(BROKEN)[q]>0);S[LOST]+=one;hole(LOSTHAIRS)[k]+=one;}
/** The fallen hair q is gone. The last one of the list takes its number. */
static void forget(int q){
 loosen(count+q,-1e300,1e300);const int k=(int)fell(WHO)[q],l=(int)(S[FALLEN]-=1);int *at=lastOf+k;while(*at!=q)at=olderOf+*at;*at=olderOf[q];if(l==q)return;
 const int m=(int)fell(WHO)[l];at=lastOf+m;while(*at!=l)at=olderOf+*at;*at=q;olderOf[q]=olderOf[l];each(f,GONES)F[f*goneRoom+q]=F[f*goneRoom+l];rename(count+l,count+q);
}
/** Chance per stroke that a tangle opens because one of its hairs slides through it with its loose side, times 2^31. It depends on what holds that side: R = the tangles that it has to slide through, this one too, and the drag of the hair on the way, times the friction against the usual one;
 *  a tip slides with its scales, a root end against them. Most strokes pull weakly and a few strongly: 1 / (1 + (e^(R / TAIL) - 1) / c). Two numbers that can be read set it: LOSS = the chance for R = 1, TAIL = tangles after which it is e times smaller. Without friction every stroke opens every tangle.
 *  The table goes in steps of a quarter of a tangle, from 0 on. */
enum {QUARTERS=1028};static word slipsTip[2][QUARTERS],slipsRoot[2][QUARTERS];static number slippery=-1;
static void slipTables(number slick){
 if(slick==slippery)return;
 slippery=slick;const number mean=.5*(S[SCALESWITH]+S[SCALESAGAINST]),c=(power(1/S[TAIL])-1)*S[LOSS]/(1-S[LOSS]);
 each(wet,2)each(n,QUARTERS){
  const number f=S[FRICTION]*slick*(wet?S[WETTER]:1)*n*.25/(mean*S[TAIL]),tip=c/(c+power(S[SCALESWITH]*f)-1),root=c/(c+power(S[SCALESAGAINST]*f)-1);
  slipsTip[wet][n]=n>=QUARTERS-4?0:(word)(2147483648.*tip);slipsRoot[wet][n]=n>=QUARTERS-4?0:(word)(2147483648.*root);
 }
}
/** A loose hair that is wound round nothing and hooked nowhere lies in the loc until strokes have moved it out: with each stroke it slides out at one of its ends like through a tangle, against the drag of all its hair and the grip of a twist. `strokes` = also those of today. */
static void drop(int today){
 for(int q=0;q<(int)S[FALLEN];q++){
  const int h=count+q;if(numberOf[h]>0){fell(AGE)[q]=0;continue;}
  const number tip=fell(TIP)[q],root=fell(ROOT)[q];
  if(today){
   const int i=pieceOf((tip+root)/2);number r=4*(1+carried(root)-carried(tip));const int n=r<QUARTERS-1?(int)r:QUARTERS-1;
   fell(AGE)[q]+=(((number)slipsTip[0][n]+slipsRoot[0][n])*strokes[2*i]+((number)slipsTip[1][n]+slipsRoot[1][n])*strokes[2*i+1])/(2147483648.*4096);
  }
  if(fell(AGE)[q]<-ln(chance(nameOf(h),rowOf(h,1),0xfffffff0u)))continue;
  const int k=(int)fell(WHO)[q];const number made=away(h,tip,root);lose(k,q);S[LOSTMM]+=made;hole(GONEMM)[k]+=made;forget(q--);
 }
}
/** What becomes of a hair that a hand has just taken: 0 = what nothing holds in the loc is gone at once, 1 = all of it is gone, 2 = it lies in the loc like one that fell by itself. */
static void handled(int away){const int q=(int)S[FALLEN]-1;if(away==1)loosen(count+q,-1e300,1e300);if(away!=2)fell(AGE)[q]=1e300;drop(0);}
/** The hair of hole k is pulled out of the skin now. */
void export(pluck)(int k,int away){falls(k);handled(away);}
/** Hair h breaks at the place x. Its outer part is a loose hair from now on, with what holds it; what stands grows on, with a blunt end. The inner part of a fallen hair keeps its number and gets another name, so its root end draws anew. @returns number of the outer part, -1 when there is no hair at this place */
static int split(int h,number x){
 const int stands=h<count,k=holeOf(h);const number tip=tipAt(h);if((stands&&(hole(OUT)[k]>0||hole(GEN)[k]<0))||!(tip<x)||!(x<=rootAt(h)))return -1;
 const int q=(int)S[FALLEN]++,n=count+q,o=h-count,old=stands?kindOf(k):(int)fell(OLD)[o];
 fell(WHO)[q]=k;fell(GENERATION)[q]=stands?hole(GEN)[k]:fell(GENERATION)[o];fell(TIP)[q]=tip;fell(ROOT)[q]=x;fell(HAIRSPEED)[q]=stands?hole(SPEED)[k]:fell(HAIRSPEED)[o];fell(BIRTH)[q]=stands?bornOf(k):fell(BIRTH)[o];fell(OLD)[q]=old;fell(PART)[q]=stands?hole(BREAKS)[k]:fell(PART)[o];fell(AGE)[q]=0;fell(BROKEN)[q]=1;fell(AGES)[q]=stands?hole(AGEING)[k]:fell(AGES)[o];
 olderOf[q]=lastOf[k];lastOf[k]=q;int all=0,across=0;inOrder(h);threads[n].mixed=0;
 each(w,2){
  const int from=2*h+w,to=2*n+w;const word first=headOf[from];word j=first,end=nothing;
  for(;j!=nothing&&T[j].x<x;all++){tangle *t=T+j;end=j;across+=isFirst(t,h)&&sideOfTangle(t);const word more=*nextOf(t,h);if(isFirst(t,h))t->a=(t->a&~hairBits)|(word)n;else t->b=(word)n;j=more;}
  headOf[to]=end==nothing?nothing:first;tailOf[to]=end;if(end!=nothing)*nextOf(T+end,n)=nothing;headOf[from]=j;if(j==nothing)tailOf[from]=nothing;else *lastBefore(T+j,h)=nothing;
 }
 numberOf[n]=all;acrossOf[n]=across;numberOf[h]-=all;acrossOf[h]-=across;each(f,ENDS)E[f*hairs+n]=E[f*hairs+h];limitOf[2*n]=limitOf[2*h];
 if(stands){hole(CUTAT)[k]=x;hole(BREAKS)[k]+=1;}else{fell(TIP)[o]=x;fell(PART)[o]=PARTS+S[HALVES];S[HALVES]+=1;fell(AGE)[o]=0;limitOf[2*h+1]=firstLimit(h,1);}
 newEnd(n,1);newEnd(h,0);rank(n);rank(h);if(stands)reachSkin(k);return n;
}
/** The hair of hole k breaks at the place x, or is cut there. @returns 0 when there is no hair at this place */
int export(snap)(int k,number x,int away){if(split(k,x)<0)return 0;handled(away);return 1;}
/** The hair of hole k belongs to another loc now: when it is too short to reach back to its old place there, it stands on the skin. @param {int} bare - 1 = a stub that scissors left, round which nothing is wound any more */
void export(stand)(int k,int bare){if(bare)loosen(k,-1e300,1e300);reachSkin(k);}
/** A comb has freed the hair of hole k from all that it was wound round, and it goes to another loc. From now on it takes the way over the scalp that leads there (`RUNNEXT`): the same hair, with its root and its tip that much further out or in, as seen from the loc. */
void export(lead)(int k){
 loosen(k,-1e300,1e300);const number way=hole(RUNNEXT)[k]-hole(RUN)[k];
 if(way!=0){
  const int stands=!(hole(OUT)[k]>0)&&hole(GEN)[k]>=0&&hole(BORN)[k]<=S[DAY],old=kindOf(k);const number tip=tipOf(k),root=rootOf(k),speed=hole(SPEED)[k];
  if(stands)between(k,tip,root,-1);
  for(int q=lastOf[k];q>=0;q=olderOf[q])fell(BIRTH)[q]-=way; // what lies in the loc stays where it is
  hole(RUN)[k]=hole(RUNNEXT)[k];if(hole(CUTAT)[k]>-1e17)hole(CUTAT)[k]+=way;
  if(stands)between(k,tip+way,root+way,1);
 }
 reachSkin(k);
}
/** Strength of the hair of hole k at piece i against that of an average hair that nothing has weathered: its cross section, and what sun, bleach and heat have left. Part of it lies outside there, part inside. */
static number strongAt(int k,int i){return hole(AREA)[k]/(.7853981633974483*S[WIDE]*S[WIDE])*(S[OUTER]*part(SOUND)[i]+(1-S[OUTER])*part(SOUNDIN)[i]);}
/** Loose hair is combed, `times` times. The comb draws every hair along its loose part, from its last winding to the skin, and catches on the way. How hard it catches is spread like e^(-pull / CATCHAT), with the strength of an average hair as 1. A hair breaks when one of its catches, `CATCHES` for each 50 mm, is stronger than it is. What comes away with nothing to hold it is gone. */
static void combs(number times){
 if(!(times*S[CATCHES]>0))return;
 each(k,count){
  if(hole(OUT)[k]>0||hole(GEN)[k]<0||hole(BORN)[k]>S[SINCE])continue;
  const number root=rootOf(k),from=most(tipOf(k),freeTo[2*k+1]),mm=(root-from)*hole(SPEED)[k];if(!(mm>0))continue;
  const word who=nameOf(k),row=rowOf(k,0),c=0xf0000000u+2*(word)S[SINCE];
  if(-ln(chance(who,row,c))<times*S[CATCHES]*mm/50*power(-strongAt(k,pieceOf((root+from)/2))/S[CATCHAT])&&split(k,from+(root-from)*chance(who,row,c+1))>=0){S[COMBED]+=1;handled(0);}
 }
}
/** The same with a brush or a comb that somebody takes to the loose hair without twisting it. */
void export(comb)(number times){combs(times);drop(0);}
/** Loose hair is combed together, stretched and turned into the loc: all new growth and, below it, the first `TOREACH` mm of the loc. What is locked
 *  already keeps its shape, and a coil or twist that is still in order is not stretched. Every piece remembers how much of its order comes from
 *  twisting, and in which ways it was twisted. A loc that is rolled gets round again, as far as it is still soft; one that is pulled through the same place again and again splits there.
 *  Where the whole loc is drawn through its own root, the soft places of the rest are squeezed on the way, and a part of that stays (`TOSQUEEZE`).
 *  The hair that is closer to the skin than `above` mm stays as it is. `GATHERED` keeps the place down to which the hair was laid. */
void export(retwist)(int way,number above){
 combs(S[WAYS+way*WAY+TOCOMB]);
 const number *w=S+WAYS+way*WAY,*hairs=part(HAIRS),*hair=part(HAIR),*holds=part(HOLDS);number *order=part(ORD),*contour=part(CONT),*packing=part(PACKING),*added=part(ADDED),*steady=part(STEADY),*opens=part(OPENS),*style=part(STYLE),*turned=part(TURNED),*flat=part(FLAT),*gap=part(GAP),*gel=part(GEL),*film=part(RESIDUE),below=0,near=0;int laid=0,rest=0;
 for(int i=(int)S[SIZE]-1;i>=0;i--){
  if(!(hairs[i]>0))continue;
  near+=hair[i]/hairs[i]/contour[i];if(near<w[TOLEAVES]||(above>0&&(S[FROM]+i+1)*piece>S[SKIN]-above+1e-9))continue;
  if(!laid){laid=1;S[GATHERED]=least(S[SKIN],(S[FROM]+i+1)*piece);}
  const number h=holds[i]*S[HALF],open=1/(1+h*h),o=order[i];
  if(rest||(open*(1-o)<.5&&(below+=hair[i]/hairs[i]/contour[i])>w[TOREACH])){
   if(!(w[TOSQUEEZE]>0))break;
   rest=1;if(packing[i]<S[PACKCOIL])packing[i]+=(S[PACKCOIL]-packing[i])*open*(1-o)*w[TOSQUEEZE];continue;
  }
  flat[i]*=1-(1-w[TOROUND])*open;gel[i]=most(gel[i],w[TOGEL]);film[i]+=w[TOFILM];
  const number more=most(0,w[TOORDER]-o)*open,had=added[i],all=had+more;order[i]=o+more;contour[i]+=(w[TOCOIL]-contour[i])*more/w[TOORDER];if(packing[i]<S[PACKCOIL])packing[i]+=(S[PACKCOIL]-packing[i])*open;
  if(more>0){steady[i]=(steady[i]*had+w[TOSTEADY]*more)/all;opens[i]=(opens[i]*had+w[TOOPENS]*more)/all;added[i]=all;turned[i]=S[SINCE];if(more>had)style[i]=way+1;gap[i]=most(gap[i],w[TOGAP]*more/w[TOORDER]);}
 }
}
/** A hand takes a part of the fallen hair q out of this loc: what lies between two places, one of them beyond an end of the hair. When both are, the whole hair is gone, and the last one of the list takes its number. @returns 0 = nothing, 1 = a part, 2 = the whole hair */
int export(clip)(int q,number from,number to){
 const int k=(int)fell(WHO)[q],h=count+q;const number tip=fell(TIP)[q],root=fell(ROOT)[q],a=most(from,tip),b=least(to,root);if(!(a<b)||(a>tip&&b<root))return 0;
 const number made=away(h,a,b);S[LOSTMM]+=made;hole(GONEMM)[k]+=made;
 if(a>tip){fell(ROOT)[q]=a;loosen(h,a,1e300);rank(h);return 1;}
 if(b<root){fell(TIP)[q]=b;loosen(h,-1e300,b);rank(h);return 1;}
 lose(k,q);forget(q);return 2;
}
/** Room for `m` numbers behind a list of words at the end of the memory. */
static number *numbersBehind(word *end,int m){number *p=(number *)(((unsigned long)end+15)&~15ul);upTo((unsigned long)(p+m+1));return p;}
/** What it takes to get hair h out of some of its tangles: those with hairs of the neighbour `to`, or with `rest` all the others. A tangle opens when one of its two hairs slides through it with a loose side, and that side has to slide through everything beyond it first: the number of tangles that it goes through, and the drag of its hair on the way. The weakest way counts:
 *  the tip of h slides out of the last ones, and where it is easier the other hair slides out of the first ones; the same from its root end; or only the others slide. A knot does not open. Two coils that only hook into each other come apart sideways, see `hookHolds`, and count for nothing in the way of an end. The scales make no difference for such a slow pull in one direction. `act` = do it. @returns tangles of the strongest pull on that way, 1e300 when there is none */
static number weakest(int h,word to,int rest,int act){
 const int m=numberOf[h],loose=h>=count;word *on=(word *)(T+used);number *upTip=numbersBehind(on+m,m);int p=0,firstKnot=m,lastKnot=-1;number windings=0;const number *tight=part(TIGHT);
 eachOn(h,j){on[p]=j;if(isKnot(T+j)){if(firstKnot==m)firstKnot=p;lastKnot=p;}if(!isHook(T+j))windings+=tight[T[j].piece];upTip[p]=windings;p++;}
 const number tipGrip=carried(tipAt(h)),rootGrip=carried(rootAt(h));number best=1e300,all=0;int from=0,at=-1;
 #define asked(t) (((isFirst(t,h)?sideOfTangle(t):0)==to)!=rest)
 #define partner(t) (isFirst(t,h)?(int)(t)->b:(int)((t)->a&hairBits))
 #define other(which,t) which##Beyond(threads+partner(t),isFirst(t,h)?(t)->rb:(t)->ra,(t)->x)
 #define tipHolds(t) (other(tips,t)==255?1e300:(other(tips,t)+1)*tight[(t)->piece]+carried((t)->x)-carried(tipAt(partner(t))))
 #define rootHolds(t) (other(roots,t)==255?1e300:(other(roots,t)+1)*tight[(t)->piece]+carried(rootAt(partner(t)))-carried((t)->x))
 #define easier(t) (isKnot(t)?1e300:kindOfTangle(t)==HOOK?hookHolds((int)(t)->piece):least(tipHolds(t),rootHolds(t)))
 for(p=m-1;p>=0;p--)if(asked(T+on[p])){const number w=p>=firstKnot?1e300:most(all,most(tight[T[on[p]].piece],upTip[p])+carried(T[on[p]].x)-tipGrip);if(w<best){best=w;from=0;at=p;}all=most(all,easier(T+on[p]));}
 if(all<best){best=all;from=2;}
 if(loose){all=0;for(p=0;p<m;p++)if(asked(T+on[p])){const number w=p<=lastKnot?1e300:most(all,most(tight[T[on[p]].piece],windings-(p?upTip[p-1]:0))+rootGrip-carried(T[on[p]].x));if(w<best){best=w;from=1;at=p;}all=most(all,easier(T+on[p]));}}
 if(!act||best>=1e300)return best;
 for(p=0;p<m;p++)if(asked(T+on[p])&&(from==2||(from?p<at:p>at))){ // here the other hair slides
  const tangle *t=T+on[p];if(t->a==nothing||(!isFirst(t,h)&&(int)t->b!=h))continue;
  if(kindOfTangle(t)==HOOK){untie(on[p]);continue;}
  const int b=partner(t),tip=tipHolds(t)<=rootHolds(t);const number x=t->x;if(tip)loosen(b,-1e300,x);else loosen(b,x,1e300);
 }
 if(from<2){number x=from?1e300:-1e300;eachOn(h,j)if(asked(T+j))x=from?least(x,T[j].x):most(x,T[j].x);if(from)loosen(h,x,1e300);else loosen(h,-1e300,x);}
 return best;
}
/** A hand draws hair h out of what holds it in the neighbour `to`, on the weakest way. @returns what it took, as in `weakest`; 1e300 = it does not come out */
number export(release)(int h,int to){holding(1);return weakest(h,(word)to,0,1);}
/** What it takes to draw a part of hair h out of everything that holds it: what lies beyond the place x, as far as its tip, or with `rootEnd` as far as its root end. That end slides through its tangles, and the drag of the whole part counts; where it is easier, the other hairs slide off it instead, from some tangle on. `ready` goes before.
 *  @returns tangles of the strongest pull on the weakest way, 1e300 when it does not come out: there is a knot on the way, or its root end stands in the skin */
number export(gripOf)(int h,number x,int rootEnd){
 if(rootEnd&&h<count)return 1e300;
 const number tip=tipAt(h),root=rootAt(h),part=rootEnd?carried(root)-carried(most(x,tip)):carried(least(x,root))-carried(tip);const int m=numberOf[h];upTo((unsigned long)((word *)(T+used)+m+1));word *on=(word *)(T+used);int n=0,knot=0;number best=0,windings=0;const number *tight=part(TIGHT);
 eachOn(h,j)if(rootEnd?T[j].x>=x:T[j].x<=x)on[n++]=j;
 each(p,n){const tangle *t=T+on[rootEnd?n-1-p:p];knot|=isKnot(t);if(kindOfTangle(t)!=HOOK)windings+=tight[t->piece];best=least(most(best,easier(t)),knot?1e300:most(tight[t->piece],windings)+part);}
 return most(best,part);
}
void export(ready)(void){holding(1);}
/** One row for every hair and every neighbour whose hairs it is wound round: hair; neighbour + 1; what gets it out there, and out of everything else (see `weakest`; 1e300 for what stands in the skin); windings with that neighbour; other tangles; place of the last one before the two sides part, as seen from the skin, in the neighbour and here (NaN = nothing holds it here, it comes straight from the skin); place of the knot in the neighbour that comes first from here, NaN when there is none; hooks with that neighbour.
 *  They lie at `where(10)` behind everything else. @returns how many */
enum {OFHAIR,TO,THERE,HERE,TURNS,OTHERS,CROSSES,STAYS,KNOT,HOOKS,ROW};
int export(crossers)(void){
 holding(1);
 int n=0,longest=0;each(h,count+(int)S[FALLEN])if(numberOf[h]>longest)longest=numberOf[h];
 number *rows=numbersBehind((word *)(T+used)+longest,longest+2)+longest+2;packed=rows;
 each(h,count+(int)S[FALLEN]){
  if(!acrossOf[h])continue;
  word sides=0;eachOn(h,j)if(isFirst(T+j,h)&&sideOfTangle(T+j))sides|=1u<<sideOfTangle(T+j);
  for(word to=1;to<32;to++)if(sides>>to&1){
   number row[ROW]={h,to,weakest(h,to,0,0),h<count?1e300:weakest(h,to,1,0),0,0,0./0.,0./0.,0./0.,0};int was=-1;number x=0,firstKnot=0./0.;
   eachOn(h,j){
    const tangle *t=T+j;const int there=isFirst(t,h)&&sideOfTangle(t)==to;row[!there?OTHERS:kindOfTangle(t)==HOOK?HOOKS:TURNS]+=1;if(there&&isKnot(t)){row[KNOT]=t->x;if(!(firstKnot==firstKnot))firstKnot=t->x;}
    if(was>=0&&was!=there){row[CROSSES]=there?t->x:x;row[STAYS]=there?x:t->x;}was=there;x=t->x;
   }
   if(was==1&&h<count){row[CROSSES]=x;row[STAYS]=0./0.;}else if(was==1&&row[OTHERS]==0){row[CROSSES]=x;}
   if(row[CROSSES]>row[STAYS])row[KNOT]=firstKnot; // its root end lies over there
   upTo((unsigned long)(rows+(n+1)*ROW));each(f,ROW)rows[n*ROW+f]=row[f];n++;
  }
 }
 return n;
}
/** The pieces up to number n hold loose hair from now on, as if nobody had ever made a loc of it: in its own coil, in no twist, with room around it. */
static void unmade(int n){each(i,n){part(ORD)[i]=part(ADDED)[i]=part(STEADY)[i]=part(GEL)[i]=part(FLAT)[i]=part(GAP)[i]=part(JOINS)[i]=part(CLOSED)[i]=part(HOLDS)[i]=0;part(PACKING)[i]=S[PACKLOOSE];const number c=part(CURLED)[i],s=1-(1-1/S[REST])*c;part(CONT)[i]=part(OWNCOIL)[i]=1/s;}}
/** Place on the hair of hole k that lies so many mm of hair from the skin. */
static number placeOn(int k,number mm){const number root=rootOf(k),r=hole(RUN)[k]+bornOf(k),s=hole(SPEED)[k],x=root-mm/s;return most(tipOf(k),stoodOnDay0(k)&&x<r?least(root,r)-(mm-s*most(0,root-r)):x);}
/** Everything that lies nearer to the tip than the place x is cut off. Every hair that was cut has a new, blunt end there. With `left` from 0 on it is clippers instead: each hair that stands in the skin keeps so many mm of hair, and all that lies in the loc is gone with it. */
void export(cut)(number x,number left){
 const int shaved=left>=0;if(shaved)x=1e300;number *inPiece=part(HAIRS),*hair=part(HAIR),*volume=part(VOLUME),*holds=part(HOLDS);const int j=shaved?0:pieceOf(x);
 for(int i=0;i<used;i++)if(T[i].a!=nothing&&T[i].x<x)untie((word)i);
 each(k,count){
  if(hole(OUT)[k]>0||hole(GEN)[k]<0||hole(BORN)[k]>S[DAY])continue;
  const int old=kindOf(k);const number tip=tipOf(k),root=rootOf(k),to=shaved?placeOn(k,left):least(x,root);if(!(tip<to))continue;
  const number mm=away(k,tip,to);hole(CUTOFF)[k]+=mm;S[CUTMM]+=mm;hole(CUTAT)[k]=to;
 }
 for(int q=0;q<(int)S[FALLEN];q++){
  const int k=(int)fell(WHO)[q];const number tip=fell(TIP)[q],root=fell(ROOT)[q],to=least(x,root);if(!(tip<x))continue;
  const number mm=away(count+q,tip,to);hole(CUTOFF)[k]+=mm;S[CUTMM]+=mm;
  if(root>x){fell(TIP)[q]=x;continue;}
  lose(k,q);forget(q--);
 }
 each(h,count+(int)S[FALLEN])rank(h);if(shaved){each(k,count)hang(k);unmade((int)S[SIZE]);}
 each(i,j)inPiece[i]=hair[i]=volume[i]=holds[i]=part(HOOKSUM)[i]=part(PLAIN)[i]=0;
}
/** A hook draws loose hair through the loc between two places: `times` windings on every loose part of a hair that is longer than `GRABS` mm of hair there, and `perMm` more for every mm of it, each at a place of its own. `loopsPerMm` = see `loops`. `side` = 0, or number of the neighbour + 1 whose hair it is hooked into. `id` tells two such acts of one day apart. */
enum {GRABS=4};
/** The same hook takes hair that is held on both sides and draws a loop of it through the other loc `side`, `perMm` of them for each mm of hair. */
static void loops(number from,number to,number perMm,int side,int id){
 const number *hair=part(HAIR);into=(word)side;
 for(int i=pieceOf(from);i<=pieceOf(to-1e-9);i++){
  const int at=(int)S[FROM]+i;const word who=~(word)(big)S[LOC],row=(word)at^((word)(long long)S[DAY]*2654435761u+(word)id*40503u+0x20000001u);const int many=whole(perMm*hair[i]+chance(who,row,0xfffffff1u));
  each(t,many){const word c=(word)t*DRAWS;const number x=(at+chance(who,row,c+PLACE))*piece;word a=nothing;for(word u=WHOSE;u<DRAWS&&a==nothing;u++)a=hairAt((int)(drawn(who,row,c+u)%(word)count),x);if(a!=nothing&&x>=from&&x<to)tie((int)a,HOOK,x,who,row,c);}
 }
 into=0;
}
void export(stitch)(number from,number to,number times,number perMm,number loopsPerMm,int side,int id){
 const int n=count+(int)S[FALLEN];into=(word)side;
 // A hook takes the hair as it finds it. So what is loose is noted for all hairs before the first winding is made, in a list that holds something else otherwise.
 number *loose=limitOf;each(j,2*n)loose[j]=freeTo[j];
 each(h,n)each(which,2){
  number a=which?most(tipAt(h),loose[2*h+1]):tipAt(h),b=which?rootAt(h):least(rootAt(h),loose[2*h]);if(h<count&&(hole(OUT)[h]>0||hole(GEN)[h]<0||hole(BORN)[h]>S[DAY]))continue;
  if(which&&!(loose[2*h+1]>-1e299))continue; // nothing holds it yet, so its two loose parts are one
  a=most(a,from);b=least(b,to);const number mm=(b-a)*(h<count?hole(SPEED)[h]:fell(HAIRSPEED)[h-count]);if(!(mm>GRABS))continue;
  const word who=nameOf(h),row=rowOf(h,which)^((word)(long long)S[DAY]*2654435761u+(word)id*40503u+1u);const int many=whole(times+perMm*mm+chance(who,row,0xfffffff1u));
  each(t,many){const word c=(word)t*DRAWS;tie(h,which&&h>=count?BYROOT:BYTIP,a+(b-a)*chance(who,row,c+PLACE),who,row,c);}
 }
 into=0;if(loopsPerMm>0)loops(from,to,loopsPerMm,side,id);
 each(h,n)each(w,h<count?1:2)limitOf[2*h+w]=firstLimit(h,w);
}
/** A comb works from the end of the loc up to the place x, `times` strokes on every hair, with a pull of `damp` against that in dry, clean hair. What nothing holds in the skin or behind x comes out; what sits behind x with more than it bears breaks there. A hair that stands in the skin stays.
 *  Its tangles are undone from the end on, so it breaks at a knot, where one of the two hairs has to give, each as often as the other, and where the comb catches it, as in `combs`. What is left is loose hair. */
void export(combOut)(number x,number times,number damp){
 holding(1);const number *tight=part(TIGHT);const word when=2*(word)S[SINCE];
 for(int q=0;q<(int)S[FALLEN];q++){
  const int h=count+q;const number tip=fell(TIP)[q],root=fell(ROOT)[q];if(fell(AGE)[q]<0)continue;fell(AGE)[q]=0;if(!(tip<x))continue;int all=!(root>x);
  if(!all){number in=carried(root)-carried(x);eachTurn(h,j)if(T[j].x>=x)in+=isKnot(T+j)?1e9:tight[T[j].piece];all=!(in*S[HOLDSWITH]*damp>S[BREAKSAT]*strongAt((int)fell(WHO)[q],pieceOf(x)));}
  if(all)fell(AGE)[q]=-1;else{const int o=split(h,x);if(o>=0){fell(AGE)[o-count]=-1;S[COMBED]+=1;}}
 }
 each(k,count){
  if(hole(OUT)[k]>0||hole(GEN)[k]<0||hole(BORN)[k]>S[DAY]||!(tipOf(k)<x))continue;
  const word who=nameOf(k),row=rowOf(k,0);number at=-1e300;
  for(word j=headOf[2*k];j!=nothing&&T[j].x<x;j=*nextOf(T+j,k))if(isKnot(T+j)&&(chance((word)(T[j].left^(word)(long long)T[j].since),when,0xfffffff2u)<.5)==isFirst(T+j,k))at=T[j].x;
  if(at>-1e299){const int o=split(k,at);if(o>=0){fell(AGE)[o-count]=-1;S[COMBED]+=1;}}
  const number tip=tipOf(k),to=least(x,rootOf(k)),mm=(to-tip)*hole(SPEED)[k];if(!(mm>0))continue;
  // The innermost of its catches that is stronger than the hair: so many in 50 mm, spread over all that the comb goes along.
  const number rate=times*S[CATCHES]/50*power(-strongAt(k,pieceOf((to+tip)/2))/S[CATCHAT]),far=-ln(chance(who,row,0xfffffff3u+(when<<3)))/most(1e-12,rate);
  if(far<mm){const int o=split(k,to-far/hole(SPEED)[k]);if(o>=0){fell(AGE)[o-count]=-1;S[COMBED]+=1;}}
 }
 for(int q=0;q<(int)S[FALLEN];q++)if(fell(AGE)[q]<0){
  const int k=(int)fell(WHO)[q];const number l=away(count+q,fell(TIP)[q],fell(ROOT)[q]);hole(GONEMM)[k]+=l;S[LOSTMM]+=l;lose(k,q);forget(q--);
 }
 for(int i=0;i<used;i++)if(T[i].a!=nothing&&T[i].x<x)untie((word)i);
 unmade(pieceOf(x));drop(0);if(!(x<S[SKIN]))each(k,count)hang(k);
}
/** Scissors take the tip of hair h off at the place x. */
void export(snip)(int h,number x){
 const int k=holeOf(h),q=h-count;const number tip=tipAt(h);if(!(x>tip&&x<rootAt(h)))return;
 const number l=away(h,tip,x);hole(CUTOFF)[k]+=l;S[CUTMM]+=l;
 if(h<count)hole(CUTAT)[k]=x;else fell(TIP)[q]=x;loosen(h,-1e300,x);rank(h);
}
/** Lets the compiler work on two pieces at a time: the arrays never overlap. */
#define pieces2(i,n) _Pragma("clang loop vectorize(assume_safety)") for(int i=0;i<(n);i++)
/** Steps 6 to 8: how orderly, how dense and how long every piece is after the strokes of a day.
 *  Order has two parts. What a coil brings along of its own hair stays through water. What a twist added (`ADDED`) is hair that was pulled straight for it: in water
 *  it goes back towards its own coil, and the twist is lost in the same measure, as far as its way of twisting lets it open (`OPENS`). A coil that the weight below it draws longer opens nothing, and it sets nothing in order either. `STEADY` = share of the
 *  shortening that a twist keeps away, and of what strokes would undo of it: a loc that was pulled through its own root is a knot, a twisted strand is held by nothing.
 *  Hair that leaves a twist springs apart at once, as far as no holds keep it; the slow way to the final packing comes on top.
 *  Hair that a relaxer or heat has straightened has a longer coil, or none, and so has straight hair from outside (`curlAt`). Dried gel keeps damp air away from the twist.
 *  Wet coils are soft, and the loc below hangs on them: they come to rest the longer, the heavier it is for each of its hairs (`RESTS`). A coil that stands s0 of its length high stands s0 + (1 - s0) x / (1 + x) high under a load, with x = load / load that opens it half of the way.
 *  Strands that cross each other need some hair for their way, also when that hair has no coil to go back into (`PATHS`, by the way they were laid). As long as they lie in order the piece has at least that much. */
static void settle(int n,int wet){
 const number *soaked=part(SOAKED),*hair=part(HAIR),*force=part(FORCE),*undoes=part(KEEP),*holds=part(HOLDS),*mess=part(MESS),*steady=part(STEADY),*opens=part(OPENS),*own=part(OWNCOIL),*inPiece=part(HAIRS),*volume=part(VOLUME);number *order=part(ORD),*packing=part(PACKING),*contour=part(CONT),*added=part(ADDED),*rests=part(RESTS),*frees=part(FREES);const number *film=part(RESIDUE),*hung=part(HUNG),*gel=part(GEL);
 const number stir=S[STIR],pack=S[PACK],loosely=S[PACKLOOSE],coiled=S[PACKCOIL],locked=S[PACKLOCKED],hold2=S[PACKHOLD]*S[PACKHOLD],stiffen=S[STIFFEN],rest=S[REST],draw=S[DRAWIN],high=1/rest,shrinks=S[SHRINK],untwist=wet?S[UNTWIST]:0;
 {const number *style=part(STYLE);number heavy=0,most_=1;for(int q=0;q<STYLES;q++)most_=most(most_,S[PATHS+q]);each(i,n){const number x=wet&&inPiece[i]>0?S[LOAD]*heavy/inPiece[i]:0,q=curlAt(i),own=q<1?1-(1-high)*q:high;frees[i]=q<1?1/own:rest;rests[i]=1/(own+(1-own)*x/(1+x));if(frees[i]<most_){const number way=1+(S[PATHS+(int)style[i]]-1)*added[i];frees[i]=most(frees[i],way);rests[i]=most(rests[i],way);}heavy+=volume[i]*(1+film[i])+(inPiece[i]>.5?hung[i]:0);}}
 pieces2(i,n){
  const number f=force[i],h=holds[i],close=h*h/(h*h+hold2),stiff=h/stiffen,p=packing[i],c=contour[i],a=added[i],back=(rests[i]-c)*(soaked[i]*shrinks)*(1-gel[i])/(1+stiff*stiff)*(1-steady[i]*a),far=own[i]-c,way=far>.01?most(0,least(back,far))/far:soaked[i],rub=-stir*undoes[i]*(mess[i]+.02),stay=power(rub),a1=a*power(rub*(1-steady[i]))*(1-untwist*opens[i]*way),o=most(0,order[i]-a)*stay+a1;
  const number puff=loosely+(coiled-loosely)*o,open=(coiled-loosely)*(order[i]-o)*(1-close),p0=p-open>loosely?p-open:p<loosely?p:loosely,c1=c+back;const int is=hair[i]>0;
  order[i]=is?o:order[i];added[i]=is?a1:a;packing[i]=is?p0+(puff+(locked-puff)*close-p0)*(1-power(-pack*f)):p;contour[i]=is?c1+(frees[i]-c1)*(1-power(-draw*f))*h/(h+stiffen):c;
 }
}
/** Windings that find room on a hair of average speed from the tip end of the loc to the place x, and the place for such a number. */
static number roomTo(number x){const int i=pieceOf(x);return part(ROOM)[i]+part(OPEN)[i]*least(piece,x-((int)S[FROM]+i)*piece);}
static number placeFor(number sum,int i){const int n=(int)S[SIZE];while(i<n-1&&part(ROOM)[i+1]<=sum)i++;const number o=part(OPEN)[i];return ((int)S[FROM]+i)*piece+(o>0?least(piece*(1-1e-12),(sum-part(ROOM)[i])/o):0);}
/** Place up to which a coil or twist grips like so many tangles, counted from the tip end of the loc. */
static number gripAt(number sum){int a=0,b=(int)S[SIZE];while(b-a>1){const int m=(a+b)/2;if(twist[m]>sum)b=m;else a=m;}const number more=twist[a+1]-twist[a];return ((int)S[FROM]+a+(more>0?least(1,(sum-twist[a])/more):0))*piece;}
/** A loose end goes round over so much hair at most [mm]. */
static const number swings=50;
/** One day of a loose end, the tip (0) or the root end (1) of hair h at the place x; `far` = the other end of the hair. It is free up to its first winding, or up to where a twist grips it. Each place on this free part where it touches another hair becomes a winding with the same chance per stroke. What lies behind a winding is held from both sides and cannot go round anything any more, so the free part gets shorter with each of them: an end makes a few windings quickly and more of them only slowly. */
static void winds(int h,int which,number x,number far,number speed,number g){
 if(!(g>0))return;
 number *sum=end(SUM,which)+h,*made=end(MADE,which)+h,before=0;
 for(;;){
  number a=which?most(far,most(freeTo[2*h+1],x-swings/speed)):x,b=which?x:least(far,least(freeTo[2*h],x+swings/speed));if(!(b>a))return;
  const number grip=along(twist,b)-along(twist,a);if(grip>.02){ // most ends are in no twist
   const number first=-ln(chance(nameOf(h),rowOf(h,which),GRIPPED));if(grip>first){if(which)a=gripAt(along(twist,b)-first);else b=gripAt(along(twist,a)+first);}
  }
  const number from=roomTo(a),free=speed*(roomTo(b)-from);if(!(free>0))return;
  if(before>0)*sum*=free/before;else *sum+=free*g;
  if(*sum<limitOf[2*h+which])return;
  *sum-=limitOf[2*h+which];before=free;const word who=nameOf(h),row=rowOf(h,which),c=(word)*made*DRAWS;*made+=1;limitOf[2*h+which]=firstLimit(h,which);
  tie(h,(word)which,least(placeFor(from+chance(who,row,c+PLACE)*free/speed,pieceOf(a)),b),who,row,c);
 }
}
/** One day of the loops in a piece: coils of two hairs hook into each other without a loose end, where they touch and nothing holds them yet. */
static void hook(int i){
 const number l=part(HAIR)[i],more=l>0?part(HOOKY)[i]*part(GAIN)[i]*S[LOOPS]*(S[WINDSHARE]/S[WIDE]*part(TOUCHES)[i]*part(PACKING)[i]*(1-part(ORD)[i])*l/2-part(TANGLES)[i]):0;if(!(more>0))return;
 number *sum=part(HOOKSUM)+i,*made=part(HOOKMADE)+i;*sum+=more;const int at=(int)S[FROM]+i;const word who=~(word)(big)S[LOC],row=(word)at;
 for(;;){
  const word c=(word)*made*DRAWS;const number limit=-ln(chance(who,row,c+LIMIT));if(*sum<limit)return;*sum-=limit;*made+=1;
  const number x=(at+chance(who,row,c+PLACE))*piece;word a=nothing;for(word t=WHOSE;t<DRAWS&&a==nothing;t++)a=hairAt((int)(drawn(who,row,c+t)%(word)count),x);
  if(a==nothing){const int k=(int)(drawn(who,row,c+KNOTTED)%(word)count);for(int t=0;t<count&&a==nothing;t++)a=hairAt((k+t)%count,x);}
  if(a!=nothing)tie((int)a,HOOK,x,who,row,c);
 }
}
/** Smooth step from 0 at half of the way to bare hair to 1 at one and a half times of it: hairs differ in how long they last. */
static number fray(number worn){number t=worn-.5;t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
/** 9. Wear. What lies outside rubs its scales off, and a hair without them frays and breaks. Every piece knows how many layers its outer hairs and its inner hairs have lost (`WORN`, `WORNIN`), and what share of their strength is left (`SOUND`, `SOUNDIN`).
 *  Strokes also break dried gel, and a wash takes grease and a part of the old product out of the hair. Salt (oil below 0: it makes hair rough as grease makes it smooth) goes with any water. What lies on hair from old product or hard water lets more lint stick.
 *  Of 700 hairs the share OUTER lies outside; of fewer hairs more, because a thin strand has more outside for its size. When an outer hair breaks, the next one from inside takes its place, so the outer hairs of that piece are on average a little less worn again. */
static void weather(const number *day){
 const int n=(int)S[SIZE];const number *rubbed=part(RUBBED),*inPiece=part(HAIRS);number *worn=part(WORN),*wornIn=part(WORNIN),*sound=part(SOUND),*soundIn=part(SOUNDIN),*lint=part(LINT),*frayed=part(FRAYED),*made=part(FRAYS);
 const number off=S[WEAROFF],in=S[WEARIN],bare=S[BARE],shade=power(-day[SUN]),bleach=power(-1.5*day[SUN]),washed=1-(day[SOAP]>0?S[LINTOUT]*day[WET]:0),lints=S[LINTS]*day[DUST],soap=1-day[SOAP],rinsed=1-S[RINSES]*day[SOAP],lime=day[LIME],stick=S[STICKS],filmAt=S[FILMAT],lasts=S[GELLASTS],wet=day[WET];number *oil=part(OIL),*gel=part(GEL),*film=part(RESIDUE),*dark=part(DARK);
 pieces2(i,n){const number r=rubbed[i]*off;const int is=inPiece[i]>0;worn[i]+=is?r:0;wornIn[i]+=is?in*r:0;sound[i]*=is?shade:1;lint[i]=is?lint[i]*washed+rubbed[i]*lints*(1+stick*film[i]/(film[i]+filmAt)):lint[i];dark[i]*=is?bleach:1;oil[i]*=oil[i]<0?1-wet:soap;gel[i]*=power(-rubbed[i]/lasts);film[i]=film[i]*rinsed+(is?lime:0);}
 // Grease of the scalp creeps along the hair from the skin, oil comes from a hand (`OILED` = hair that what comes in a day is enough for [mm3]), and a part of it never washes out. What flakes off the scalp stays in the hair beside it.
 if(S[GREASE]>0||S[OILED]>0||S[FLAKES]>0){const number *deep=part(DEEP);number mm3=0;{const number *volume=part(VOLUME);each(i,n)mm3+=volume[i];}const number grease=S[GREASE],at=S[GREASEAT],all=S[OILED]/most(1,mm3),flakes=S[FLAKES],old=all*S[OILSTAYS];pieces2(i,n){const number near=power(-deep[i]/at),more=grease*near+all;const int is=inPiece[i]>0;oil[i]+=is?(1-oil[i])*(1-power(-more)):0;lint[i]+=is?flakes*near:0;film[i]+=is?old:0;}}
 each(i,n){
  if(!(worn[i]>.5*bare)||!(inPiece[i]>.5))continue;
  const number h=inPiece[i],share=S[OUTER]*__builtin_sqrt(700/h),outer=h*(share<1?share:1),r=rubbed[i]*off/bare;frayed[i]+=r*(outer*fray(worn[i]/bare)/sound[i]+(h-outer)*in*fray(wornIn[i]/bare)/soundIn[i]);
  const int at=(int)S[FROM]+i;const word who=~(word)(big)S[LOC],row=(word)at^0x80000000u;
  for(int t=0;t<64;t++){
   const word c=(word)made[i]*DRAWS;const number limit=-ln(chance(who,row,c+LIMIT));if(frayed[i]<limit)break;frayed[i]-=limit;made[i]+=1;
   const number x=(at+chance(who,row,c+PLACE))*piece;word a=nothing;for(word u=WHOSE;u<DRAWS&&a==nothing;u++)a=hairAt((int)(drawn(who,row,c+u)%(word)count),x);
   if(a==nothing||split((int)a,x)<0)continue;
   S[WORNOFF]+=1;const number renew=outer>1?1/outer:1;worn[i]+=(wornIn[i]-worn[i])*renew;sound[i]+=(soundIn[i]-sound[i])*renew;
  }
 }
}
/** How much pull the loc bears at every piece [N]. Each hair that passes a place carries until it breaks, or until one of its two sides is drawn out of what holds it there, its windings and the drag of its coils; a root in the skin is not drawn out. Not all of them are taut at once, so they bear the share TOGETHER of the sum.
 *  `grip` = from this place outwards something has got hold of every hair, so that none slips out of it, as a zip or a machine does; below every place = nothing has. */
static const number nothingGrips=-1e300;
static void strength(number grip){
 holding(1);const int n=(int)S[SIZE],all_=count+(int)S[FALLEN];const number *tight=part(TIGHT),*outer=part(SOUND),*inner=part(SOUNDIN);number *strong=part(STRONG);each(i,n)strong[i]=0;
 // The windings of every hair side by side, from its tip to its root end: going along the lists would jump through the memory for each of them.
 typedef struct {float x;word piece;} turn;int *from=(int *)(T+used);upTo((unsigned long)(from+2*all_+2));int *to=from+all_+1,sum=0;each(h,all_){from[h]=to[h]=sum;sum+=threads[h].turns;}from[all_]=sum;
 turn *turns=(turn *)(((unsigned long)(to+all_+1)+15)&~15ul);upTo((unsigned long)(turns+sum+1));
 each(j,used){
  const tangle *t=T+j;if(t->a==nothing||kindOfTangle(t)==HOOK)continue;
  each(w,2){const int h=(int)(w?t->b:t->a&hairBits);int m=to[h]++;while(m>from[h]&&turns[m-1].x>t->x){turns[m]=turns[m-1];m--;}turns[m]=(turn){t->x,t->piece};}
 }
 each(h,all_){
  const int k=holeOf(h);if(h<count&&(hole(OUT)[k]>0||hole(GEN)[k]<0||hole(BORN)[k]>S[DAY]+1))continue;
  const number tip=tipAt(h),root=rootAt(h);if(!(root>tip))continue;
  const int end=to[h];number all=0,m=0;for(int j=from[h];j<end;j++)all+=tight[turns[j].piece];
  const number low=carried(tip),high=carried(root),thick=hole(AREA)[k]/(.7853981633974483*S[WIDE]*S[WIDE]);int j=from[h];const int z=pieceOf(root-1e-9);
  for(int i=pieceOf(tip);i<=z;i++){
   const number a=((int)S[FROM]+i)*piece,x=.5*(most(a,tip)+least(a+piece,root)),here=carry[i]+drag[i]*(x-a);while(j<end&&turns[j].x<x)m+=tight[turns[j++].piece];
   const number out=tip<grip?1e300:m+here-low,in=h<count?1e300:all-m+high-here;strong[i]+=least(least(out,in)*S[HOLDSWITH],S[BREAKSAT]*(thick*(S[OUTER]*outer[i]+(1-S[OUTER])*inner[i])))*least(1,(least(a+piece,root)-most(a,tip))/piece);
  }
 }
 each(i,n)strong[i]*=S[TOGETHER];
}
void export(bears)(number grip){strength(grip);}
/** Which hairs go when the loc tears at the place x and what lies beyond it is pulled away: they get the age -1. A fallen hair goes with the side that holds more of it. One that stands in the skin slides out of the end, or breaks at x when the end holds it with more than it bears: the same hold, and the same `grip`, as in `strength`. */
static void divide(number x,number grip){
 const number *tight=part(TIGHT);
 for(int q=0;q<(int)S[FALLEN];q++){
  const int h=count+q;const number tip=fell(TIP)[q],root=fell(ROOT)[q];fell(AGE)[q]=0;if(!(tip<x))continue;
  int away=root<=x;if(!away){number out=carried(x)-carried(tip),in=carried(root)-carried(x);eachTurn(h,j){if(T[j].x<x)out+=tight[T[j].piece];else in+=tight[T[j].piece];}away=out>in;}
  if(away)fell(AGE)[q]=-1;
 }
 each(k,count){
  if(hole(OUT)[k]>0||hole(GEN)[k]<0||!(tipOf(k)<x)||!(rootOf(k)>x))continue;
  number held=carried(x)-carried(tipOf(k));for(word j=headOf[2*k];j!=nothing&&T[j].x<x;j=*nextOf(T+j,k))held+=tight[T[j].piece];
  if(tipOf(k)<grip||held*S[HOLDSWITH]>S[BREAKSAT]*strongAt(k,pieceOf(x))){const int h=split(k,x);if(h>=0)fell(AGE)[h-count]=-1;}
 }
}
/** The loc tears at the place x. What stays keeps what it is tangled with. */
static void tear(number x,number grip){
 number mm=0;divide(x,grip);
 for(int q=0;q<(int)S[FALLEN];q++)if(fell(AGE)[q]<0){
  const int k=(int)fell(WHO)[q];const number l=away(count+q,fell(TIP)[q],fell(ROOT)[q]);hole(CUTOFF)[k]+=l;mm+=l;lose(k,q);forget(q--);
 }
 S[CUTMM]+=mm;S[TORN]+=mm;S[TEARS]+=mm>0;
}
/** The same when somebody tears it there, or something that it is caught in does. */
void export(rip)(number x,number grip){holding(1);tear(x,grip);}
/** What came off: asked of a copy of the loc as it was right before it was cut or torn at the place x. All that stays with the scalp is taken out of this copy, so the end is left, with all that holds its hairs to each other. */
void export(outer)(number x,int torn,number grip){
 holding(1);
 if(torn)divide(x,grip);
 else{
  const int n=(int)S[FALLEN];each(q,n)fell(AGE)[q]=fell(ROOT)[q]<=x?-1:0;
  each(h,count+n){if(h<count&&(hole(OUT)[h]>0||hole(GEN)[h]<0||hole(BORN)[h]>S[DAY]))continue;if(h>=count&&fell(AGE)[h-count]<0)continue;const int o=rootAt(h)<=x?(h<count?(falls(h),count+(int)S[FALLEN]-1):-1):split(h,x);if(o>=0)fell(AGE)[o-count]=-1;}
 }
 each(k,count)if(!(hole(OUT)[k]>0)){loosen(k,-1e300,1e300);hole(OUT)[k]=1;}
 each(k,count)hole(GEN)[k]=-1;
 for(int q=0;q<(int)S[FALLEN];q++)if(fell(AGE)[q]<0)fell(AGE)[q]=0;else forget(q--);
}
/** What the neighbours bear of the loc [N], through the hairs that are wound round theirs: for every piece in `MESS`, of all that lies from the tip to there. This loc knows only its own half of the hairs between two locs, so each counts twice. @returns the sum */
static number besides(void){
 const int n=(int)S[SIZE];number *sum=part(MESS),all=0;each(i,n)sum[i]=0;
 each(h,count+(int)S[FALLEN]){
  if(!acrossOf[h])continue;
  word sides=0;eachOn(h,j)if(isFirst(T+j,h)&&sideOfTangle(T+j))sides|=1u<<sideOfTangle(T+j);
  for(word to=1;to<32;to++)if(sides>>to&1){
   number x=-1e300;eachOn(h,j)if(isFirst(T+j,h)&&sideOfTangle(T+j)==to)x=most(x,T[j].x);
   sum[pieceOf(x)]+=2*S[TOGETHER]*least(weakest(h,to,0,0)*S[HOLDSWITH],S[BREAKSAT]*strongAt(holeOf(h),pieceOf(rootAt(h)-1e-9)));
  }
 }
 each(i,n)all=sum[i]+=all;return all;
}
/** 10. Hands, collars and whatever a loc gets caught in pull at it. The strongest pull of a day is spread like e^(-pull / PULLS) and takes hold anywhere along the loc. A day counts as often as hands were in the hair against the usual (`TUGS`), and `PULLED` is the sum of these days. Four times a year the program looks whether one of them was more than the loc bears between the skin and there, and every day when few roots are left. If so, it tears at the weakest place on that way. What has grown together with a neighbour further out, or was combined with it, is held there too.
 *  What pulls takes hold of a stretch of `GRASP` mm, so nearer to the end than that only a part of the pull gets to a place. */
enum {QUARTER=91,GRASP=15};
/** @param {number} roots - what its roots bear [N], 1e300 when there are plenty of them @returns 1 when it tears. Where it does stands in `TEARAT`, and loc.js calls `rip`, because it keeps what comes off. 2 when the roots give first, and all of it comes off */
static int pulls(number roots){
 const number times=S[PULLED];S[PULLED]=0;if(!(times>0))return 0;
 strength(nothingGrips);besides();const number *inPiece=part(HAIRS),*hair=part(HAIR),*contour=part(CONT),*strong=part(STRONG),*beside=part(MESS);number length=0,risk=0,weak=roots;
 const int all=whole(S[SKIN]/piece)-(int)S[FROM],n=all<(int)S[SIZE]?all:(int)S[SIZE]; // whole pieces that have left the skin
 #define bearsAt(i) ((strong[i]+beside[i])/least(1,(z+stretch(i)/2)/GRASP))
 #define stretch(i) (inPiece[i]>.5?hair[i]/inPiece[i]/contour[i]:0)
 each(i,n)length+=stretch(i);if(!(length>0))return 0;
 number z=length;for(int i=n-1;i>=0;i--)if(inPiece[i]>.5){z-=stretch(i);weak=least(weak,bearsAt(i));risk+=stretch(i)*power(-weak/S[PULLS]);}
 const word who=~(word)(big)S[LOC],row=0x40000000u,c=2*(word)S[SINCE];const number limit=-ln(chance(who,row,c))*length/times;if(!(limit<risk))return 0;
 number left=chance(who,row,c+1)*risk;int at=-1;weak=roots;z=length;
 for(int i=n-1;i>=0;i--)if(inPiece[i]>.5){z-=stretch(i);const number b=bearsAt(i);if(b<weak){weak=b;at=i;}left-=stretch(i)*power(-weak/S[PULLS]);if(left<=0)break;}
 if(at<0)return roots<1e300?2:0;
 S[TEARAT]=((int)S[FROM]+at+.5)*piece;return 1;
}
/** 11. The hairs that stand in the skin carry all that lies in the loc without a root: fallen hair, and what hangs on it. When too few of them are left, as on a bald patch, or something heavy hangs on a loc that is still loose, it is too much for them. */
enum {FEWROOTS=4}; // with a hair in more than one of so many holes, and nothing that hangs on it, a loc is never near that
/** The innermost place where something hangs on the loc, -1e300 when nothing does. Cuffs are squeezed on: what runs through them is held there as well as it bears. */
static number cuffAt(void){int i=(int)S[SIZE]-1;while(i>=0&&!(part(HUNG)[i]>0))i--;return i<0?-1e300:((int)S[FROM]+i)*piece;}
/** What the hair that stands in hole k carries of the loc [N]: until it slides out of all that holds it, or breaks at the skin. Gives a negative number when it breaks first. `cuff` = see `cuffAt`. `holding(1)` comes before. */
static number carries(int k,number cuff){
 if(hole(OUT)[k]>0||hole(GEN)[k]<0||hole(BORN)[k]>S[DAY])return 0;
 const number root=rootOf(k);number held=carried(root)-carried(tipOf(k));eachTurn(k,j)held+=part(TIGHT)[T[j].piece];
 const number slides=held*S[HOLDSWITH],breaks=S[BREAKSAT]*strongAt(k,pieceOf(root-1e-9));return slides>breaks||tipOf(k)<cuff?-breaks:slides;
}
/** What its roots bear of the loc [N]. Where that is less than `enough`, its neighbours help. */
static number borne(number enough){
 const number cuff=cuffAt();number bears=0;holding(1);each(k,count){const number c=carries(k,cuff);bears+=c<0?-c:c;}
 bears*=S[TOGETHER];return bears<enough?bears+besides():bears;
}
/** Weight of all that lies in the loc without a root, and of what hangs on it [N]. @param {int} wet - was it soaked today? */
static number burden(int wet){
 number hung=0,bulk=0;const int n=(int)S[SIZE],gone=(int)S[FALLEN];each(i,n)hung+=part(HUNG)[i];
 each(q,gone)bulk+=fell(HAIRSPEED)[q]*most(0,fell(ROOT)[q]-fell(TIP)[q])*hole(AREA)[(int)fell(WHO)[q]];
 return (bulk*(wet?S[SOAKS]:1)+hung)*S[NEWTON];
}
/** Is the day too much for the loc? @returns 0 = no, 1 = it tears at `TEARAT`, 2 = its roots no longer bear it */
static int tooMuch(int day,int wet){
 int stand=0;each(k,count)stand+=hole(GEN)[k]>=0&&!(hole(OUT)[k]>0)&&!(hole(BORN)[k]>S[DAY]);
 const int few=FEWROOTS*stand<=count;number roots=1e300;
 if(few||cuffAt()>-1e300){const number load=burden(wet);if(load>0){roots=borne(few?1e300:load);if(roots<load)return 2;}}
 return few||day%QUARTER==0?pulls(few?roots:1e300):0;
}
/** So all of it comes off at the skin: hairs that hold more than they bear break there, the others slide out of it. */
void export(comeOff)(void){
 number mm=0;const number cuff=cuffAt();holding(1);each(k,count)if(carries(k,cuff)<0)split(k,rootOf(k)-1e-6);
 for(int q=0;q<(int)S[FALLEN];q++){const int k=(int)fell(WHO)[q];const number l=away(count+q,fell(TIP)[q],fell(ROOT)[q]);hole(CUTOFF)[k]+=l;mm+=l;lose(k,q);forget(q--);}
 S[CUTMM]+=mm;
}
/** Hair that left the skin more than `SETTLED` mm of growth ago, about a year, changes slowly: its tangles and its loose ends are looked at once in `WEEK` days, with all the strokes since the last time. */
enum {SETTLED=110,WEEK=7};
/** How much of the strokes of a night and of a day finds each piece still wet. A loc dries through its surface, so the time goes with its width. `before` = hours that a loc of 8 mm needed after the last wash, `since` days ago; `dries` = the same for the wash of today. It is washed `AWAKE` hours before the night. What stays wet longer than a day can get mouldy inside. */
static void drying(int n,number before,number since,number dries){
 const number *volume=part(VOLUME),*packing=part(PACKING),*contour=part(CONT);number *night=part(DAMPNIGHT),*day=part(DAMPDAY),*mould=part(MOULD);const number bed=S[AWAKE],past=24*(since-1);
 each(i,n){
  const number wide=__builtin_sqrt(most(0,volume[i])*contour[i]*(1.2732395447351628/piece)/packing[i])/8,h=before*wide-bed-past,t=dries*wide;
  night[i]=most(0,least(1,h/7.5));day[i]=least(1,most(0,least(1,(h-7.5)/15.5))+bed/16*least(1,t/bed));if(t>24)mould[i]+=(t-24)/24;
 }
}
/** What the strokes of a day do. `weekly` = it is the day for the old part of the loc too. */
static void live(const number *day,int weekly){
 const int n=(int)S[SIZE],young=(int)least(n,most(0,whole((S[SKIN]-SETTLED)/piece)-(int)S[FROM]));number *later=part(LATER),*laterWet=part(LATERWET),*laterGain=part(LATERGAIN);
 number *inPiece=part(HAIRS),*hair=part(HAIR),*holds=part(HOLDS),*order=part(ORD),*packing=part(PACKING),*contour=part(CONT),*luck=part(LUCK),*many=part(TANGLES),*hooks=part(HOOKED);
 number *force=part(FORCE),*wetForce=part(WETFORCE),*mess=part(MESS),*deep=part(DEEP),*keep=part(KEEP),*gain=part(GAIN),*open=part(OPEN),*space=part(ROOM),*rubbed=part(RUBBED),*gel=part(GEL),*dampNight=part(DAMPNIGHT),*dampDay=part(DAMPDAY);int anyWet=0;
 const number since=S[SINCE]-S[DAMPSINCE],before=S[DAMP]>0&&since<8?S[DAMP]:0,dries=day[WET]>0?day[DRIES]:0;const int damp=before>0||dries>0;
 // 1. Strokes that reach each piece: how far it gives way decides how much of a stroke works on its hairs. A free end goes along with what rubs it.
 //    Two things make the hairs inside move against each other. What presses squeezes the piece, the less the closer it is packed. And what rubs over a loc bends it, however firm it is: its hairs are sheared by half its width over the radius of the bend (`KNEADS`, and `BENDS` = the square of how far this stroke bends it against a roll in bed).
 //    A loc that swings (`SWINGS`) presses with its own weight: in kPa for each g 9.81 x mass per mm [g] over half its width, with the mass = 1.3 mg x area of its hair, and its width from that area and the packing.
 number far=0;for(int i=n-1;i>=0;i--){const number l=inPiece[i]>0?hair[i]/inPiece[i]/contour[i]:0;deep[i]=far+l/2;far+=l;force[i]=wetForce[i]=rubbed[i]=0;}
 const number wet=day[WET],mist=day[MIST],seeps=day[SEEPS];number *soaked=part(SOAKED);if(seeps>0)pieces2(i,n){const number w=wet*power(-deep[i]/seeps);soaked[i]=w>mist?w:mist;}else pieces2(i,n)soaked[i]=wet>mist?wet:mist;
 if(wet>0)pieces2(i,n)gel[i]*=1-.95*soaked[i];
 if(damp)drying(n,before,since,dries);
 // At night the root lies where it grows. The further out, the more a loc lies where locs hang, at the sides and the back.
 number *night=part(NIGHTS);pieces2(i,n)night[i]=S[HANGS]+(S[NIGHT]-S[HANGS])*power(-deep[i]/S[HANGAT]);
 const number *volume=part(VOLUME);number *weighs=open;int hung=-1; // the list `open` is free until step 3
 for(const number *s=day+STROKES;s<day+DAYSIZE&&s[RUBS]>0;s+=STROKE){
  const number rubs=s[RUBS]*S[OWN],rub=s[WEARS]*S[OWN],atNight=s[ATNIGHT]>0?1:0,press=s[PRESS],slide=s[SLIDE],fade=s[FADE],q2=S[SQUASH]*S[SQUASH],k2=S[KNEADS]*S[KNEADS]*s[BENDS],isWet=s[ISWET];anyWet|=isWet>0;
  if(fade>0)pieces2(i,n)keep[i]=power(-deep[i]/fade);else pieces2(i,n)keep[i]=1;
  if(s[REACHES]>0){const number begins=s[BEGINS],ends=s[REACHES];each(i,n)if(deep[i]<begins||deep[i]>ends)keep[i]=0;}
  const number stuck=S[GELS];const int swings=s[SWINGS]>0;
  if(swings!=hung){hung=swings;if(swings)pieces2(i,n){const number mm2=volume[i]*contour[i]/piece;weighs[i]=9.81*.0013*1.7724538509055159*__builtin_sqrt((mm2>0?mm2:0)*packing[i]);}else pieces2(i,n)weighs[i]=1;}
  if(!damp||isWet>0)pieces2(i,n){const number p=packing[i],give=press*weighs[i]/(p*p*p),g2=give*give+k2,o=order[i],share=keep[i]*(1+atNight*(night[i]-1)),f=rubs*(g2/(g2+q2)*(1-o)+slide*weighs[i]*o)*share*(1-stuck*gel[i]);force[i]+=f*(1-isWet);wetForce[i]+=f*isWet;rubbed[i]+=rub*weighs[i]*share;}
  else{ // the loc is still damp from the last wash, here more and there less
   const number soft2=S[SOFTER]*S[SOFTER],slideWet=slide*S[SLIDEWET];const number *w=atNight>0?dampNight:dampDay;anyWet=1;
   pieces2(i,n){const number p=packing[i],give=press*weighs[i]/(p*p*p),g1=give*give,g2=g1+k2,s2=g1*soft2+k2,o=order[i],share=rubs*keep[i]*(1+atNight*(night[i]-1))*(1-stuck*gel[i]);force[i]+=(g2/(g2+q2)*(1-o)+slide*weighs[i]*o)*share*(1-w[i]);wetForce[i]+=(s2/(s2+q2)*(1-o)+slideWet*weighs[i]*o)*share*w[i];rubbed[i]+=rub*weighs[i]*keep[i]*(1+atNight*(night[i]-1));}
   // Hair keeps the shape in which it dries. A loc that lies under the head while it dries gets flat, as long as it is not locked.
   if(atNight>0){number *flat=part(FLAT);const number hold2=S[PACKHOLD]*S[PACKHOLD],most_=S[FLATTENS],at=S[FLATAT];pieces2(i,n){const number h=holds[i];flat[i]+=(most_>flat[i]?most_-flat[i]:0)*(1-power(-rubs*night[i]*w[i]/at))*hold2/(h*h+hold2);}}
  }
 }
 const number end=S[ENDFREE];if(end>0)pieces2(i,n){const number e=1-power(-(far-deep[i])/end);force[i]*=e;wetForce[i]*=e;}
 // Dry and wet strokes of each piece in 1/4096, for step 4, then all of them together.
 each(i,n){const number a=force[i]*luck[i],b=wetForce[i]*luck[i];strokes[2*i]=(word)least(1073741824.,4096*a+.5);strokes[2*i+1]=(word)least(1073741824.,4096*b+.5);force[i]=a+b;keep[i]=a*day[EASES]+b;}
 each(i,young){later[i]+=strokes[2*i];laterWet[i]+=strokes[2*i+1];strokes[2*i]=(word)least(1073741824.,later[i]);strokes[2*i+1]=(word)least(1073741824.,laterWet[i]);}
 // 2. Order around a place: the mean over about one coil turn (3 pieces to both sides); beyond the end of the loc there is nothing.
 each(i,n){number m=0;const int from=i<3?-i:-3,to=i>n-4?n-1-i:3;for(int j=from;j<=to;j++)m+=(4-(j<0?-j:j))*(1-order[i+j]);mess[i]=m/16;}
 // 3. Loose ends wind round what they touch, and loops hook. `OPEN` = places per mm of hair that can still become a winding, hooked or not; in a coil or twist the hairs lie side by side and do not cross, so there are fewer. Two holds for each tangle, one on each hair.
 const number touch=S[WINDSHARE]/S[WIDE],wind=S[WIND];curls(n);const number *touches=part(TOUCHES);
 pieces2(i,n){const number l=hair[i],o=touch*touches[i]*packing[i]*(1-order[i])-(l>0?2*(many[i]-hooks[i])/l:0);const int is=l>0;open[i]=is&&o>0?o:0;gain[i]=1-power(-wind*force[i]*(1-order[i]));}
 number sum=0;each(i,n){space[i]=sum;sum+=open[i]*piece;}
 each(i,young)laterGain[i]+=gain[i];
 holding(0);
 #define gainAt(i) ((i)>=young?gain[i]:weekly?laterGain[i]:0)
 each(k,count)if(!(hole(OUT)[k]>0)&&hole(GEN)[k]>=0){const number tip=tipOf(k);winds(k,0,tip,rootOf(k),hole(SPEED)[k],gainAt(pieceOf(tip)));}
 for(int q=0;q<(int)S[FALLEN];q++){
  const number tip=fell(TIP)[q],root=fell(ROOT)[q];const int a=pieceOf(tip),b=pieceOf(root-1e-9);if(b<young&&!weekly)continue;
  winds(count+q,0,tip,root,fell(HAIRSPEED)[q],gainAt(a));winds(count+q,1,root,tip,fell(HAIRSPEED)[q],gainAt(b));
 }
 each(i,n)hook(i);
 // 4. A winding slips open when the loose side of one of its two hairs is pulled through it. A hook opens when one of its two hairs is pulled aside. Each one has drawn once how much it stands.
 each(h,count+(int)S[FALLEN]){const number root=rootAt(h);if(weekly||pieceOf(root)>=young){threads[h].tip=(int)(4*carried(tipAt(h)));threads[h].root=(int)(4*carried(root));}}
 slipTables(day[SLICK]);int gone=0,some=0;word *slipped=(word *)(T+used);upTo((unsigned long)(slipped+used+1));{const number *tight=part(TIGHT);each(i,n)grips4[i]=(word)(256*least(1000,tight[i])+.5);}
 const int first=(int)S[FROM];const word *tip=slipsTip[0],*root=slipsRoot[0],*wetTip=slipsTip[1],*wetRoot=slipsRoot[1];
 // Two coils that hook into each other come apart sideways, and that is as hard for all in a piece. Hardly any of them ever does. So a piece looks at its hooks only when a day is too much for the weakest of them.
 each(i,n){
  dueOf[i]=0;if(i<young&&!weekly)continue;
  const int a=(int)(4*hookHolds(i)+.5);const big h=2*((big)tip[a<QUARTERS?a:QUARTERS-1]*strokes[2*i]+(big)wetTip[a<QUARTERS?a:QUARTERS-1]*strokes[2*i+1])>>16;
  if(!h||h<leastOf[i]-wornBy[i])wornBy[i]+=(word)h;else{dueOf[i]=h<nothing?(word)h:nothing;leastOf[i]=nothing;some=1;}
 }
 if(some){
  #define tooMuchFor(j) {const tangle *t=T+(j);if(t->a!=nothing&&isHook(t)&&dueOf[t->piece]){const word i=t->piece,l=t->left-wornBy[i];if(l<=dueOf[i])slipped[gone++]=(word)(j);else if(l<leastOf[i])leastOf[i]=l;}}
  each(i,n)if(dueOf[i])for(word j=firstHook[i];j<firstHook[i+1];j++)tooMuchFor(j)
  for(int j=laid;j<used;j++)tooMuchFor(j)
  each(i,n)if(dueOf[i]){leastOf[i]+=wornBy[i];wornBy[i]+=dueOf[i];}
 }
 // Windings: those of the old part once a week, all others every day.
 #define beyond(n,more) ((n)+((more)>0?(more):0)<QUARTERS?(n)+((more)>0?(more):0):QUARTERS-1)
 each(fresh,2)for(int j=fresh?laid:(int)firstTurn[weekly?0:young],to=fresh?used:laid;j<to;j++){
  tangle *t=T+j;const word i=t->piece;if(isKnot(t)||isHook(t)||((int)i<young&&!weekly))continue;
  const thread *f=threads+(t->a&hairBits),*s=threads+t->b;const float at=t->x;const int x=(int)(4*(carry[i]+drag[i]*(at-(first+(int)i)*piece)));const word g=grips4[i];
  word a=(tipsBeyond(f,t->ra,at)+1)*g>>6,b=(rootsBeyond(f,t->ra,at)+1)*g>>6,c=(tipsBeyond(s,t->rb,at)+1)*g>>6,d=(rootsBeyond(s,t->rb,at)+1)*g>>6;a=(word)beyond((int)a,x-f->tip);b=(word)beyond((int)b,f->root-x);c=(word)beyond((int)c,x-s->tip);d=(word)beyond((int)d,s->root-x);
  big h=((big)tip[a]+root[b]+tip[c]+root[d])*strokes[2*i];if(anyWet||weekly)h+=((big)wetTip[a]+wetRoot[b]+wetTip[c]+wetRoot[d])*strokes[2*i+1];
  h>>=16;if(h>=t->left)slipped[gone++]=(word)j;else t->left-=(word)h;
 }
 each(j,gone)untie(slipped[j]);
 // 5. Holds per mm of hair, counted.
 const number *curl=part(BYCURL);pieces2(i,n)holds[i]=hair[i]>0?2*many[i]/hair[i]*curl[i]:0;
 // 6. Order goes, faster beside places where it is gone already, and with every wash that lets twisted hair go back into its own coil.
 // 7. Packing follows the holds. 8. So does the length.
 if(weekly)each(i,young)later[i]=laterWet[i]=laterGain[i]=0;
 settle(n,wet>0||mist>0);
 weather(day);
 if(dries>0){S[DAMP]=dries;S[DAMPSINCE]=S[SINCE];}
 if(day[TWIST]>0)retwist((int)day[TWIST]-1,0);
}
/** Strokes, water and twisting that somebody chose, on top of the day that is over. Nothing grows meanwhile. */
void export(act)(void){live(D,0);drop(1);}
/** Goes on until a day. Gives 0 when it is there, 1 when holes are due to get a new hair before the day `DAY`+1 is over, 2 when the list of fallen hairs is full, 3 when there are too few pieces, 4 when the day is over and the loc tears at `TEARAT`, 5 when it is over and its roots no longer bear the loc. */
int export(go)(number until,int hairsAreDone){
 number *born=hole(BORN),*stops=hole(STOPS),*fall=hole(FALLS),*next=hole(NEXT),*speed=hole(SPEED),*gen=hole(GEN),*out=hole(OUT),*full=hole(FULL),*run=hole(RUN),*area=hole(AREA),*bornAt=hole(BORNAT),*made=hole(MADEAT),*ageing=hole(AGEING),*inPiece=part(HAIRS),*hair=part(HAIR),*volume=part(VOLUME);const number thins=S[THINS],mean=1/(1-thins/2);
 while(S[DAY]<until){
  const number day=S[DAY];const int d=(int)(day-S[G0]);const number a=G[d],b=G[d+1];
  const int need=whole((b+S[FARTHEST])/piece)-(int)S[FROM]+1;if(need>room)return 3;
  for(int i=(int)S[SIZE];i<need;i++){part(ORD)[i]=part(ADDED)[i]=part(STEADY)[i]=part(OPENS)[i]=part(STYLE)[i]=part(TURNED)[i]=part(CLOSED)[i]=part(TANGLES)[i]=part(HOOKED)[i]=part(HOOKSUM)[i]=part(HOOKMADE)[i]=0;part(WORN)[i]=part(WORNIN)[i]=part(LINT)[i]=part(FRAYED)[i]=part(FRAYS)[i]=part(LATER)[i]=part(LATERWET)[i]=part(LATERGAIN)[i]=0;part(OIL)[i]=part(GEL)[i]=part(RESIDUE)[i]=part(FLAT)[i]=part(GAP)[i]=part(MOULD)[i]=part(HUNG)[i]=part(TINT)[i]=0;part(JOINS)[i]=S[ONE];part(SOUND)[i]=part(SOUNDIN)[i]=part(ROUGH)[i]=part(CURLED)[i]=part(DARK)[i]=1;part(PACKING)[i]=S[PACKLOOSE];part(CONT)[i]=part(OWNCOIL)[i]=S[REST];}
  if(need>S[SIZE])S[SIZE]=need;
  // On top of the hairs that fall a retwist or a day of rubbing can break some: room for one from each hole.
  if(!hairsAreDone){int due=0,fallen=0;each(k,count){due|=next[k]<=day+1;fallen+=gen[k]>=0&&fall[k]<=day+1&&!(out[k]>0);}if((int)S[FALLEN]+fallen+count+64>=goneRoom)return 2;if(due)return 1;}
  hairsAreDone=0;S[SKIN]=b;S[SINCE]=day+1;
  each(k,count){
   if(born[k]>=day&&born[k]<day+1&&gen[k]>=0){out[k]=0;newEnd(k,0);} // it may fall on the same day
   if(stops[k]>day&&born[k]<day+1){
    // A hair of full thickness that grows all day: its new hair is one or two short stretches.
    if(full[k]>0&&stops[k]>=day+1){
     const number x=a+run[k],y=b+run[k],s=speed[k],q=s*area[k]*mean;const int i=whole(x/piece+1e-12),j=i-(int)S[FROM];const number edge=(i+1)*piece,l=least(y,edge)-x;
     const number thinner=thins*ageing[k],here=1-thinner*((gen[k]==0?made[k]:0)+s*(a-most(0,bornAt[k])+l/2)); // its section in the middle of the stretch, see `lay`
     inPiece[j]+=l/piece;hair[j]+=s*l;volume[j]+=q*l*here;if(y>edge){const number m=y-edge;inPiece[j+1]+=m/piece;hair[j+1]+=s*m;volume[j+1]+=q*m*(here-thinner*s*(l+m)/2);}
    }else{grow(k,a,b);full[k]=isFull(k,b);}
   }
   if(fall[k]<=day+1&&!(out[k]>0)&&gen[k]>=0)falls(k);
  }
  live(D+DAYSIZE*d,((int)day+1)%WEEK==0);S[PULLED]+=D[DAYSIZE*d+TUGS];drop(1);if(((int)day+1)%WEEK==0)each(k,count)reachSkin(k);S[DAY]=day+1;const int gives=tooMuch((int)day+1,D[DAYSIZE*d+WET]>=1);if(gives)return 3+gives;
 }
 return 0;
}
// ---- in and out. Outside a tangle is five words: a, b, left, x, since. They lie in the order of their places, so the lists of the hairs are made by going through them once.
typedef struct {word a,b,left;float x,since;} kept;
/** Makes the lists of this loc ready for work; its n tangles lie packed at the beginning of their memory. */
void export(enter)(int n){
 used=laid=n;spare=nothing;slippery=-1;each(l,2*hairs)headOf[l]=tailOf[l]=nothing;each(h,hairs){numberOf[h]=acrossOf[h]=0;freeTo[2*h]=1e300;freeTo[2*h+1]=-1e300;threads[h]=bareThread(h);}
 each(k,count)lastOf[k]=-1;each(q,(int)S[FALLEN]){const int k=(int)fell(WHO)[q];olderOf[q]=lastOf[k];lastOf[k]=q;}
 kept *from=(kept *)(T+n);upTo((unsigned long)(from+n+1));__builtin_memcpy(from,T,(unsigned long)n*sizeof(kept));int hooks=0;each(j,n)hooks+=(from[j].a>>24&3)==HOOK;
 each(i,room){wornBy[i]=0;leastOf[i]=nothing;}each(i,room+1){firstHook[i]=(word)hooks;firstTurn[i]=(word)n;}
 int turn=n,piece_=room;
 for(int j=n-1;j>=0;j--){
  const kept k=from[j];const int a=(int)(k.a&hairBits),b=(int)k.b,i=pieceOf(k.x),is=(k.a>>24&3)==HOOK,la=2*a+is,lb=2*b+is;const word to=(word)(is?--hooks:--turn);
  while(piece_>i){piece_--;firstHook[piece_]=firstHook[piece_+1];firstTurn[piece_]=firstTurn[piece_+1];}(is?firstHook:firstTurn)[i]=to;
  T[to]=(tangle){k.a,k.b,k.left,k.x,k.since,headOf[la],headOf[lb],nothing,nothing,0,0,(word)i};
  *(headOf[la]==nothing?tailOf+la:lastBefore(T+headOf[la],a))=*(headOf[lb]==nothing?tailOf+lb:lastBefore(T+headOf[lb],b))=to;headOf[la]=headOf[lb]=to;numberOf[a]++;numberOf[b]++;acrossOf[a]+=sideOfTangle(T+to)>0;
  if(is){hangs((word)i,k.left);continue;}
  each(w,2){ // from the root end on, so its number is known when all have been counted
   const int h=w?b:a;thread *s=threads+h;*rowOn(T+to,h)=(half)(-1-s->turns);s->shift=++s->turns;if(isKnot(T+to)){s->first=k.x;if(k.x>s->last)s->last=k.x;}
   freeTo[2*h]=k.x;if(freeTo[2*h+1]==-1e300)freeTo[2*h+1]=k.x;
  }
 }
 while(piece_>0){piece_--;firstHook[piece_]=firstHook[piece_+1];firstTurn[piece_]=firstTurn[piece_+1];}
 each(h,count+(int)S[FALLEN])each(w,h<count?1:2)limitOf[2*h+w]=firstLimit(h,w);
}
static int after(const kept *p,const kept *q){return p->x!=q->x?p->x>q->x:p->a!=q->a?p->a>q->a:p->b>q->b;}
/** Packs the tangles in the order of their places, at `where(10)`. Gives their number. */
int export(leave)(void){
 const int n=(int)S[SIZE];int m=0;number *from=part(ROOM);each(i,n)from[i]=0;each(j,used)if(T[j].a!=nothing){from[T[j].piece]+=1;m++;}
 kept *packed_=(kept *)(T+used);packed=packed_;upTo((unsigned long)(packed_+m+1));number sum=0;each(i,n){const number c=from[i];from[i]=sum;sum+=c;}
 each(j,used){const tangle *t=T+j;if(t->a!=nothing)packed_[(int)(from[t->piece]++)]=(kept){t->a,t->b,isHook(t)?t->left-wornBy[t->piece]:t->left,t->x,t->since};}
 static const int gaps[]={301,132,57,23,10,4,1};int low=0;
 each(i,n){
  const int high=(int)from[i],l=high-low;kept *p=packed_+low;low=high;
  each(g,7)for(int s=gaps[g],j=s;j<l;j++){const kept x=p[j];int q=j;while(q>=s&&after(p+q-s,&x)){p[q]=p[q-s];q-=s;}p[q]=x;}
 }
 return m;
}
