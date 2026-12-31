// Strand solver: single hairs as elastic rods that bend about two axes, twist and
// stretch, touch each other and moving tools, and rub with Coulomb friction.
//
// How one time step works
//  1. Every hair gets its own set of equations for the speeds at the end of the
//     step (implicit Euler). They only couple each node with its two neighbours on
//     either side, so they are solved exactly, hair by hair ("direct solve").
//  2. Touching places are settled one after the other with the exact Coulomb rule
//     for one place. The impulse of each place is kept, so nothing is pushed twice.
//  3. 1 and 2 are repeated until both agree (outer loop), then the shape is moved
//     and the equations are set up again (Newton step).
//  4. A step in which two touching hairs move by more than half a hair width against
//     each other is thrown away and repeated with a shorter time. So no hair can
//     jump through another one.
//
// Units: mm, N, s. Mass is in tonnes (N s2/mm), stress in MPa (N/mm2).
// Sources: 11-compute.md (R32 rod, R22 and R24 contact, R55 links), equations in
// README.md. Limits: README.md, "Limits", and `limits` in solver.js.
//
// The same file is compiled for the machine (with threads) and for WebAssembly
// (one thread). It uses its own sine, arctangent and so on and forbids the compiler
// to merge multiply and add, so both give the same numbers bit for bit.
#ifndef __wasm__
#define _GNU_SOURCE
#endif
#include <stddef.h>
#include <stdint.h>

#ifdef __wasm__
#define OUT(name) __attribute__((export_name(#name))) name
extern unsigned char __heap_base;
static size_t heapTop=0;static void*spare[256];
/* Memory by size, eight sizes for each doubling. A dropped piece waits for the next request of its size, so a long
   run does not grow. The 64 bytes before each piece hold its size number. Always handed out as zeros. */
static void*take(size_t bytes){
 size_t want=bytes+128;int e=31-__builtin_clz((unsigned)want);size_t step=(size_t)1<<(e-3);want=(want+step-1)&~(step-1);
 e=31-__builtin_clz((unsigned)want);int kind=e*8+(int)((want>>(e-3))&7);
 if(spare[kind]){unsigned char*p=spare[kind];spare[kind]=*(void**)p;__builtin_memset(p,0,want-64);return p;}
 if(!heapTop)heapTop=((size_t)&__heap_base+63)&~(size_t)63;
 size_t at=heapTop,end=(at+want+63)&~(size_t)63,have=(size_t)__builtin_wasm_memory_size(0)<<16;
 if(end<at||(end>have&&__builtin_wasm_memory_grow(0,(end-have+65535)>>16)==(size_t)-1))__builtin_trap();
 heapTop=end;*(int*)at=kind;return (void*)(at+64);
}
static void drop(void*p){if(!p)return;int kind=*(int*)((unsigned char*)p-64);*(void**)p=spare[kind];spare[kind]=p;}
void*memcpy(void*restrict a,const void*restrict b,size_t n){__builtin_memcpy(a,b,n);return a;}
void*memmove(void*a,const void*b,size_t n){__builtin_memmove(a,b,n);return a;}
void*memset(void*a,int c,size_t n){__builtin_memset(a,c,n);return a;}
#else
#define OUT(name) name
#include <pthread.h>
#include <sched.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>
/* A short rest while a thread waits for work; what it is called depends on the processor. */
#if defined(__x86_64__)||defined(__i386__)
#define REST() __builtin_ia32_pause()
#elif defined(__aarch64__)
#define REST() __asm__ volatile("yield")
#else
#define REST() ((void)0)
#endif
static void*take(size_t bytes){void*p=0;if(posix_memalign(&p,64,bytes+64))abort();memset(p,0,bytes+64);return p;}
static void drop(void*p){free(p);}
#endif

#define INLINE static inline __attribute__((always_inline))
typedef double v4 __attribute__((vector_size(32),aligned(8)));
typedef struct{v4 c[4];}M4;
#define PI 3.14159265358979323846

// ---------------------------------------------------------------- small maths
// Sine, cosine, arctangent, exp and log after the public fdlibm polynomials.
INLINE double root(double x){return __builtin_sqrt(x);}
INLINE double absolute(double x){return __builtin_fabs(x);}
INLINE double larger(double a,double b){return a>b?a:b;}
INLINE double smaller(double a,double b){return a<b?a:b;}
static void sincosOf(double x,double*s,double*c){
 double k=__builtin_floor(x*0.63661977236758134308+.5);
 double y=x-k*1.57079632673412561417e+00;y-=k*6.07710050650619224932e-11;
 double z=y*y;
 double sn=y+y*z*(-1.66666666666666324348e-01+z*(8.33333333332248946124e-03+z*(-1.98412698298579493134e-04+z*(2.75573137070700676789e-06+z*(-2.50507602534068634195e-08+z*1.58969099521155010221e-10)))));
 double cs=1-.5*z+z*z*(4.16666666666666019037e-02+z*(-1.38888888888741095749e-03+z*(2.48015872894767294178e-05+z*(-2.75573143513906633035e-07+z*(2.08757232129817482790e-09-z*1.13596475577881948265e-11)))));
 int q=(int)(k-4*__builtin_floor(k*.25));
 *s=q==0?sn:q==1?cs:q==2?-sn:-cs;*c=q==0?cs:q==1?-sn:q==2?-cs:sn;
}
static double atanOf(double x){
 int neg=x<0;double base=0;if(neg)x=-x;
 if(x>2.4375){base=1.57079632679489655800;x=-1/x;}
 else if(x>1.1875){base=9.82793723247329054082e-01;x=(x-1.5)/(1+1.5*x);}
 else if(x>.6875){base=7.85398163397448278999e-01;x=(x-1)/(x+1);}
 else if(x>.4375){base=4.63647609000806093515e-01;x=(2*x-1)/(2+x);}
 double z=x*x;
 double s=z*(3.33333333333329318027e-01+z*(-1.99999999998764832476e-01+z*(1.42857142725034663711e-01+z*(-1.11111104054623557880e-01+z*(9.09088713343650656196e-02+z*(-7.69187620504482999495e-02+z*(6.66107313738753120669e-02+z*(-5.83357013379057348645e-02+z*(4.97687799461593236017e-02+z*(-3.65315727442169155270e-02+z*1.62858201153657823623e-02))))))))));
 double r=base+(x-x*s);return neg?-r:r;
}
static double atan2Of(double y,double x){
 if(x==0&&y==0)return 0;
 if(absolute(x)>=absolute(y)){double r=atanOf(y/x);return x>0?r:(y>=0?r+PI:r-PI);}
 double r=atanOf(x/y);return y>0?PI/2-r:-PI/2-r;
}
static double logOf(double x){
 union{double d;uint64_t u;}b={x};int e=(int)(b.u>>52&2047)-1023;
 b.u=(b.u&0xfffffffffffffull)|0x3ff0000000000000ull;
 if(b.d>1.41421356237309504880){b.d*=.5;e++;}
 double f=b.d-1,s=f/(2+f),z=s*s;
 double r=z*(6.666666666666735130e-01+z*(3.999999999940941908e-01+z*(2.857142874366239149e-01+z*(2.222219843214978396e-01+z*(1.818357216161805012e-01+z*(1.531383769920937332e-01+z*1.479819860511658591e-01))))));
 return e*0.69314718055994530942+(f-s*(f-r));
}
static double expOf(double x){
 if(x>700)x=700;if(x<-700)return 0;
 double k=__builtin_floor(x*1.44269504088896338700+.5),r=x-k*6.93147180369123816490e-01;r-=k*1.90821492927058770002e-10;
 double t=r*r,c=r-t*(1.66666666666666019037e-01+t*(-2.77777777770155933842e-03+t*(6.61375632143793436117e-05+t*(-1.65339022054652515390e-06+t*4.13813679705723846039e-08))));
 union{uint64_t u;double d;}b;b.u=(uint64_t)((int64_t)k+1023)<<52;
 return (1+(r*c/(2-c)+r))*b.d;
}

INLINE v4 get3(const double*p){return (v4){p[0],p[1],p[2],0};}
INLINE v4 get4(const double*p){return *(const v4*)p;}
INLINE void put3(double*p,v4 a){p[0]=a[0];p[1]=a[1];p[2]=a[2];}
INLINE double dot(v4 a,v4 b){v4 c=a*b;return c[0]+c[1]+c[2];}
INLINE v4 cross(v4 a,v4 b){
 v4 a1=__builtin_shufflevector(a,a,1,2,0,3),b1=__builtin_shufflevector(b,b,1,2,0,3);
 v4 c=a*b1-a1*b;return __builtin_shufflevector(c,c,1,2,0,3);
}
INLINE double size(v4 a){return root(dot(a,a));}
INLINE v4 axis(int k){return (v4){k==0,k==1,k==2,0};}
/* Turn of a vector by an angle about a unit axis (Rodrigues). */
static v4 turned(v4 a,v4 n,double angle){double s,c;sincosOf(angle,&s,&c);return a*c+cross(n,a)*s+n*(dot(n,a)*(1-c));}
/* Shortest turn that takes unit vector p to q, used on a. */
INLINE v4 carried(v4 a,v4 p,v4 q){v4 c=cross(p,q);double k=1+dot(p,q);if(k<1e-9)return a;v4 b=cross(c,a);return a+b+cross(c,b)*(1/k);}

INLINE M4 times(const M4*a,const M4*b){M4 r;for(int k=0;k<4;k++)r.c[k]=a->c[0]*b->c[k][0]+a->c[1]*b->c[k][1]+a->c[2]*b->c[k][2]+a->c[3]*b->c[k][3];return r;}
INLINE M4 flipped(const M4*a){
 v4 p=__builtin_shufflevector(a->c[0],a->c[1],0,4,2,6),q=__builtin_shufflevector(a->c[0],a->c[1],1,5,3,7);
 v4 r=__builtin_shufflevector(a->c[2],a->c[3],0,4,2,6),s=__builtin_shufflevector(a->c[2],a->c[3],1,5,3,7);
 return (M4){{__builtin_shufflevector(p,r,0,1,4,5),__builtin_shufflevector(q,s,0,1,4,5),__builtin_shufflevector(p,r,2,3,6,7),__builtin_shufflevector(q,s,2,3,6,7)}};
}
INLINE v4 onto(const M4*a,v4 x){return a->c[0]*x[0]+a->c[1]*x[1]+a->c[2]*x[2]+a->c[3]*x[3];}
INLINE v4 ontoFlipped(const M4*a,v4 x){M4 p={{a->c[0]*x,a->c[1]*x,a->c[2]*x,a->c[3]*x}};p=flipped(&p);return p.c[0]+p.c[1]+p.c[2]+p.c[3];}
/* Inverse of a symmetric 4 x 4 block; returns 0 when the block is not positive. */
static int inverse(const M4*a,M4*r,double low){
 double d0=a->c[0][0];if(!(d0>low))return 0;double i0=1/d0;
 double l1=a->c[0][1]*i0,l2=a->c[0][2]*i0,l3=a->c[0][3]*i0;
 double d1=a->c[1][1]-l1*a->c[0][1];if(!(d1>low))return 0;double i1=1/d1;
 double e2=a->c[1][2]-l1*a->c[0][2],e3=a->c[1][3]-l1*a->c[0][3],m2=e2*i1,m3=e3*i1;
 double d2=a->c[2][2]-l2*a->c[0][2]-m2*e2;if(!(d2>low))return 0;double i2=1/d2;
 double g3=a->c[2][3]-l2*a->c[0][3]-m2*e3,n3=g3*i2;
 double d3=a->c[3][3]-l3*a->c[0][3]-m3*e3-n3*g3;if(!(d3>0))return 0;double i3=1/d3;
 double x10=-l1,x20=-l2+m2*l1,x21=-m2,x32=-n3,x31=-m3+n3*m2,x30=-l3+m3*l1-n3*x20;
 double z33=i3,z32=x32*i3,z31=x31*i3,z30=x30*i3;
 double z22=i2+x32*z32,z21=x21*i2+x31*z32,z20=x20*i2+x30*z32;
 double z11=i1+x21*x21*i2+x31*z31,z10=x10*i1+x21*x20*i2+x31*z30,z00=i0+x10*x10*i1+x20*x20*i2+x30*z30;
 r->c[0]=(v4){z00,z10,z20,z30};r->c[1]=(v4){z10,z11,z21,z31};r->c[2]=(v4){z20,z21,z22,z32};r->c[3]=(v4){z30,z31,z32,z33};
 return 1;
}

// ---------------------------------------------------------------- the state
enum{GRAVITY_X,GRAVITY_Y,GRAVITY_Z,INERTIA,DRAG,NEWTONS,NEWTON_TOL,OUTERS,OUTER_TOL,SWEEPS,MOVE_LIMIT,SKIN,PUSH,KINETIC,LIGHT,ADHESION,SELF_SKIP,RELAX,CONTACTS,SPIN_RUB,WRAP_X,WRAP_Y,WRAP_Z,BRAKE,NUMBERS=32};
enum{I_TIME,I_STEP,I_STEPS,I_REJECTED,I_NEWTONS,I_OUTERS,I_LEFT,I_CONTACTS,I_PAIRS,I_COLOURS,I_GAP,I_MOVE,I_BUILDS,I_SOFTER,I_UNSETTLED,I_SOLVES,I_CLOSEST,I_BRAKED,I_AGAIN};
enum{E_KINETIC,E_STRETCH,E_BEND,E_TWIST,E_HEIGHT,E_GUIDE,E_WORK,E_RUB,E_DRAG,E_LOAD,E_LOST};
enum{MAT_E,MAT_G,MAT_RHO,MAT_MU,MAT_SCALES,MAT_SPARE,MATS=6};
enum{T_KIND,T_P0,T_P1=4,T_RADIUS=7,T_MU,T_SCALES,T_VELOCITY,T_TURN=13,T_CENTRE=16,T_SWING=19,T_FREQUENCY=22,T_PHASE,T_FORCE,T_TORQUE=27,T_NEW0=30,T_NEW1=33,T_SHIFT=36,T_THROUGH=39,TOOLS=40};
enum{PLANE=1,CYLINDER,SPHERE,CAPSULE};

typedef struct{
 int a,b;               // edge of the first hair, edge of the second (or -1-tool)
 int on,sticky;         // takes part; was at rest against each other last step
 double sa,sb;          // place on the edge, 0 to 1
 v4 n,ta,tb,ca,cb,vt;   // from b to a; hair directions; surface speed per spin; speed of the tool
 v4 r,u;                // impulse on a (N s), relative speed (mm/s)
 double gap,bias,sn,st,mu,da,db,stick;
 double start,wide,thin,clear; // at the start of the step: distance, sum of the widest and of the thinnest half widths, gap
}Contact;

typedef struct Sim Sim;
typedef void(*Job)(Sim*,int,int,int);
struct Sim{
 int nh,nn,nt,threads,maxN;
 int *start,*hairOf,*hold,*holdSpin;
 double *x,*v,*spin,*m1,*tau,*rest,*ha,*hb,*kap,*mat,*load,*guide,*aim,*tool;
 double *x0,*v0,*spin0,*m10,*tau0,*t,*t0,*len,*m2,*kd,*bs,*mass,*spinMass,*did,*xl,*tl;
 double *f,*q,*p,*pold,*h,*vr,*vh,*react,*pull;
 unsigned char*fix,*mark,*touched;
 double*rho,*hprim,*hdual,*hres;
 M4*A0,*A1,*A2,*Di,*L1,*L2;
 M4*Z,*W,*IW;           // give of each node, weight of the copy of its speed, its inverse
 double**scratch;M4**scratchM;
 // pairs that are near each other, with the force kept from the step before
 int np,npTool,capP;int*pa,*pb,*ps;double*pr;
 Contact*con;int*act,na;int*ord,*colourStart,nc;int*colourOf;uint64_t*used;
 int *cellOf,*cellHead,*cellList,*cell3,cells;int*cnt,*found;
 double*look,*room,*went,*brake; // how far the list looks ahead from each edge, what that leaves each node, way of the last try, extra drag (N s/mm)
 double P[NUMBERS],info[NUMBERS],energy[NUMBERS];
 double dt,dtSoft,skinNow,geo,shrink,reach,toolLook;int newton,base,built,adapt,tries,failed,form;
 int across[3];double per[3]; // cells across the patch and cells per mm where its borders wrap round
 double*links;int nl,capL;
 void*pool;
};

// ---------------------------------------------------------------- threads
#ifndef __wasm__
typedef struct{pthread_t*th;int n;atomic_int gen,left;Job job;Sim*S;int count;pthread_mutex_t m;pthread_cond_t wake;int quit;}Pool;
typedef struct{Pool*P;int k;}Hand;
static void*hand(void*arg){
 Hand H=*(Hand*)arg;free(arg);Pool*P=H.P;int last=0;
 for(;;){
  int spins=0;while(atomic_load_explicit(&P->gen,memory_order_acquire)==last&&spins<3000){spins++;REST();}
  if(atomic_load(&P->gen)==last){pthread_mutex_lock(&P->m);while(atomic_load(&P->gen)==last)pthread_cond_wait(&P->wake,&P->m);pthread_mutex_unlock(&P->m);}
  last=atomic_load(&P->gen);if(P->quit)return 0;
  int n=P->n,from=(int)((int64_t)P->count*H.k/n),to=(int)((int64_t)P->count*(H.k+1)/n);
  if(to>from)P->job(P->S,from,to,H.k);
  atomic_fetch_sub_explicit(&P->left,1,memory_order_release);
 }
}
static void openPool(Sim*S){
 if(S->threads<2)return;
 Pool*P=take(sizeof(Pool));P->n=S->threads;P->S=S;pthread_mutex_init(&P->m,0);pthread_cond_init(&P->wake,0);P->th=take(sizeof(pthread_t)*P->n);
 for(int k=1;k<P->n;k++){Hand*H=malloc(sizeof(Hand));H->P=P;H->k=k;pthread_create(&P->th[k],0,hand,H);}
 S->pool=P;
}
static void closePool(Sim*S){
 Pool*P=S->pool;if(!P)return;
 pthread_mutex_lock(&P->m);P->quit=1;atomic_fetch_add(&P->gen,1);pthread_cond_broadcast(&P->wake);pthread_mutex_unlock(&P->m);
 for(int k=1;k<P->n;k++)pthread_join(P->th[k],0);
 drop(P->th);drop(P);S->pool=0;
}
#endif
/* Runs a job over 0..count-1. The job must give the same numbers however the range is cut. */
static void each(Sim*S,Job job,int count,int least){
#ifndef __wasm__
 Pool*P=S->pool;
 if(P&&count>=least&&count>1){
  P->job=job;P->count=count;atomic_store(&P->left,P->n-1);
  pthread_mutex_lock(&P->m);atomic_fetch_add_explicit(&P->gen,1,memory_order_release);pthread_cond_broadcast(&P->wake);pthread_mutex_unlock(&P->m);
  job(S,0,(int)((int64_t)count/P->n),0);
  int spins=0;while(atomic_load_explicit(&P->left,memory_order_acquire)>0){if(++spins>2000){sched_yield();}else REST();}
  return;
 }
#endif
 (void)least;if(count>0)job(S,0,count,0);
}

// ---------------------------------------------------------------- building
int OUT(ss_version)(void){return 1;}
/* Makes room for a scene. counts: nodes of each hair (at least 3). Returns the handle. */
Sim*OUT(ss_create)(int hairs,const int*counts,int tools,int threads){
 Sim*S=take(sizeof(Sim));int nn=0,most=0;
 for(int h=0;h<hairs;h++){if(counts[h]<3)return 0;nn+=counts[h];if(counts[h]>most)most=counts[h];}
 S->nh=hairs;S->nn=nn;S->nt=tools;S->maxN=most;S->threads=threads<1?1:threads>64?64:threads;
 S->start=take(sizeof(int)*(hairs+1));S->hairOf=take(sizeof(int)*(nn+1));
 for(int h=0;h<hairs;h++){S->start[h+1]=S->start[h]+counts[h];for(int i=S->start[h];i<S->start[h+1];i++)S->hairOf[i]=h;}
 int**ints[]={&S->hold,&S->holdSpin};for(int k=0;k<2;k++){*ints[k]=take(sizeof(int)*(nn+1));for(int i=0;i<nn;i++)(*ints[k])[i]=-1;}
 double**three[]={&S->x,&S->v,&S->m1,&S->kap,&S->load,&S->aim,&S->x0,&S->v0,&S->m10,&S->t,&S->t0,&S->m2,&S->kd,&S->xl};
 for(unsigned k=0;k<sizeof(three)/sizeof(*three);k++)*three[k]=take(sizeof(double)*3*(nn+2));
 double**one[]={&S->spin,&S->tau,&S->rest,&S->ha,&S->hb,&S->guide,&S->spin0,&S->tau0,&S->len,&S->mass,&S->spinMass,&S->did,&S->pull,&S->look,&S->room,&S->went,&S->brake};
 for(unsigned k=0;k<sizeof(one)/sizeof(*one);k++)*one[k]=take(sizeof(double)*(nn+2));
 double**four[]={&S->bs,&S->f,&S->q,&S->p,&S->pold,&S->h,&S->vr,&S->vh,&S->react};
 for(unsigned k=0;k<sizeof(four)/sizeof(*four);k++)*four[k]=take(sizeof(double)*4*(nn+2));
 double**per[]={&S->rho,&S->hprim,&S->hdual,&S->hres};for(int k=0;k<4;k++)*per[k]=take(sizeof(double)*(hairs+1));
 for(int h=0;h<hairs;h++)S->rho[h]=1;
 S->mat=take(sizeof(double)*MATS*hairs);S->tool=take(sizeof(double)*TOOLS*(tools+1));S->tl=take(sizeof(double)*6*(tools+1));
 S->fix=take(4*(nn+2));S->mark=take(nn+2);S->touched=take(hairs+1);
 M4**blocks[]={&S->A0,&S->A1,&S->A2,&S->Di,&S->L1,&S->L2,&S->Z,&S->W,&S->IW};for(int k=0;k<9;k++)*blocks[k]=take(sizeof(M4)*(nn+2));
 S->scratch=take(sizeof(void*)*S->threads);S->scratchM=take(sizeof(void*)*S->threads);
 for(int k=0;k<S->threads;k++){S->scratch[k]=take(sizeof(double)*4*(most+4));S->scratchM[k]=take(sizeof(M4)*9);}
 S->used=take(sizeof(uint64_t)*(nn+2));S->cellOf=take(sizeof(int)*(nn+2));S->cellList=take(sizeof(int)*(nn+2));S->cell3=take(sizeof(int)*3*(nn+2));S->cnt=take(sizeof(int)*(nn+3));
 S->cells=1024;while(S->cells<2*nn)S->cells*=2;S->cellHead=take(sizeof(int)*(S->cells+1));
 double*P=S->P;P[INERTIA]=1;P[DRAG]=0;P[NEWTONS]=3;P[NEWTON_TOL]=1e-6;P[OUTERS]=200;P[OUTER_TOL]=1e-5;P[SWEEPS]=2;P[MOVE_LIMIT]=.5;P[SKIN]=.1;P[PUSH]=.3;P[KINETIC]=1;P[SELF_SKIP]=3;P[RELAX]=1.6;P[CONTACTS]=1;P[SPIN_RUB]=1;
 S->dtSoft=1e30;
#ifndef __wasm__
 openPool(S);
#endif
 return S;
}
void OUT(ss_free)(Sim*S){
#ifndef __wasm__
 closePool(S);
 void*all[]={S->start,S->hairOf,S->hold,S->holdSpin,S->x,S->v,S->m1,S->kap,S->load,S->aim,S->x0,S->v0,S->m10,S->t,S->t0,S->m2,S->kd,S->xl,S->spin,S->tau,S->rest,S->ha,S->hb,S->guide,S->spin0,S->tau0,S->len,S->mass,S->spinMass,S->did,S->pull,S->look,S->room,S->went,S->brake,
  S->bs,S->f,S->q,S->p,S->pold,S->h,S->Z,S->W,S->IW,S->vr,S->vh,S->react,S->rho,S->hprim,S->hdual,S->hres,S->mat,S->tool,S->tl,S->fix,S->mark,S->touched,S->A0,S->A1,S->A2,S->Di,S->L1,S->L2,S->used,S->cellOf,S->cellList,S->cell3,S->cnt,S->cellHead,
  S->pa,S->pb,S->ps,S->pr,S->con,S->act,S->ord,S->colourStart,S->colourOf,S->links};
 for(unsigned k=0;k<sizeof(all)/sizeof(*all);k++)drop(all[k]);
 for(int k=0;k<S->threads;k++){drop(S->scratch[k]);drop(S->scratchM[k]);}
 drop(S->scratch);drop(S->scratchM);
#endif
 drop(S);
}
/* Address of an array of the scene, for reading and writing from outside. */
void*OUT(ss_array)(Sim*S,int which){
 void*list[]={S->start,S->x,S->v,S->spin,S->m1,S->tau,S->rest,S->ha,S->hb,S->kap,S->mat,S->hold,S->holdSpin,S->load,S->guide,S->tool,S->P,S->info,S->energy,S->react,S->pull,S->links,S->hairOf,S->aim};
 return which<0||which>=(int)(sizeof(list)/sizeof(*list))?0:list[which];
}

/* Directions, lengths and second axis of one hair from its nodes; keeps m1 square to the hair.
   write 0 leaves m1 itself untouched, so that a scene read from a file goes on bit for bit. */
static void layOut(Sim*S,int h,int write){
 for(int i=S->start[h];i<S->start[h+1]-1;i++){
  v4 e=get3(S->x+3*i+3)-get3(S->x+3*i);double l=size(e);v4 t=e*(1/l),m=get3(S->m1+3*i);
  m=m-t*dot(m,t);double s=size(m);if(s<1e-9){m=cross(t,axis(absolute(t[0])<.7?0:1));s=size(m);}
  m=m*(1/s);put3(S->t+3*i,t);S->len[i]=l;if(write)put3(S->m1+3*i,m);put3(S->m2+3*i,cross(t,m));
 }
}
static void lay(Sim*S,int h){layOut(S,h,1);}
/* Turn of the hair about its own axis from one edge to the next, near the value it had. */
INLINE double twistAt(Sim*S,int i,double last){
 v4 a=carried(get3(S->m1+3*i-3),get3(S->t+3*i-3),get3(S->t+3*i)),b=get3(S->m1+3*i);
 double d=atan2Of(dot(cross(a,b),get3(S->t+3*i)),dot(a,b))-last;
 return last+d-2*PI*__builtin_floor(d/(2*PI)+.5);
}
/* Reads the material numbers again: stiffness, mass, natural shape. Call after any change of them. */
void OUT(ss_material)(Sim*S){
 for(int h=0;h<S->nh;h++){
  const double*M=S->mat+MATS*h;int s=S->start[h],e=S->start[h+1];double rho=M[MAT_RHO]*1e-9;
  for(int i=s;i<e;i++)S->mass[i]=0;
  for(int i=s;i<e-1;i++){
   double a=S->ha[i],b=S->hb[i],L=S->rest[i],m=rho*PI*a*b*L;
   S->mass[i]+=.5*m;S->mass[i+1]+=.5*m;S->spinMass[i]=m*(a*a+b*b)*.25;S->bs[4*i+3]=M[MAT_E]*PI*a*b/L;
  }
  S->spinMass[e-1]=1;
  for(int i=s+1;i<e-1;i++){
   double V=.5*(S->rest[i-1]+S->rest[i]),b1=0,b2=0,c=0;
   for(int j=i-1;j<=i;j++){double a=S->ha[j],b=S->hb[j];b1+=.5*M[MAT_E]*PI/4*a*a*a*b;b2+=.5*M[MAT_E]*PI/4*a*b*b*b;c+=.5*M[MAT_G]*PI*a*a*a*b*b*b/(a*a+b*b);}
   S->bs[4*i]=b1/V;S->bs[4*i+1]=b2/V;S->bs[4*i+2]=c/V;
   double k1=S->kap[3*i],k2=S->kap[3*i+1],k=root(k1*k1+k2*k2),sn=0,cs=1,g=V;
   if(k*V>1e-12){sincosOf(.5*smaller(k*V,3),&sn,&cs);g=2*sn/cs/k;}
   // The frame turns by the twist on the way: the mean of both frames sees cos(half twist).
   double tw=S->kap[3*i+2]*V;sincosOf(.5*tw,&sn,&cs);
   S->kd[3*i]=k1*g*cs;S->kd[3*i+1]=k2*g*cs;S->kd[3*i+2]=tw;
  }
 }
}
/* First call after the arrays are filled. shape 1: lay each hair out in its natural shape from its first edge.
   shape 2: take the present shape as the natural one. lengths 1: natural edge length = present length. */
void OUT(ss_ready)(Sim*S,int shape,int lengths){
 for(int h=0;h<S->nh;h++){
  lay(S,h);int s=S->start[h],e=S->start[h+1];
  if(lengths)for(int i=s;i<e-1;i++)S->rest[i]=S->len[i];
 }
 ss_material(S);
 // Given points: the second axis runs along the hair with its natural twist and no other.
 if(shape!=1)for(int h=0;h<S->nh;h++){
  for(int i=S->start[h]+1;i<S->start[h+1]-1;i++){v4 t=get3(S->t+3*i),m=carried(get3(S->m1+3*i-3),get3(S->t+3*i-3),t);if(shape==0)m=turned(m,t,S->kd[3*i+2]);put3(S->m1+3*i,m);S->tau[i]=shape==0?S->kd[3*i+2]:0;}
  lay(S,h);
 }
 for(int h=0;h<S->nh;h++){
  int s=S->start[h],e=S->start[h+1];
  if(shape==1){
   for(int i=s+1;i<e-1;i++){
    v4 t=get3(S->t+3*i-3),m=get3(S->m1+3*i-3);double tw=S->kd[3*i+2],sn,cs;sincosOf(.5*tw,&sn,&cs);
    v4 half=turned(m,t,.5*tw),half2=cross(t,half),kb=(half2*S->kd[3*i]-half*S->kd[3*i+1])*(1/cs);
    double k=size(kb);v4 m3=turned(m,t,tw),t1=t;
    if(k>1e-14){v4 n=kb*(1/k);double angle=2*atanOf(.5*k);t1=turned(t,n,angle);m3=turned(m3,n,angle);}
    put3(S->x+3*i+3,get3(S->x+3*i)+t1*S->rest[i]);put3(S->t+3*i,t1);put3(S->m1+3*i,m3);S->tau[i]=tw;
   }
   lay(S,h);
  }
  for(int i=s+1;i<e-1;i++)S->tau[i]=twistAt(S,i,shape==2?0:S->kd[3*i+2]);
  if(shape==2)for(int i=s+1;i<e-1;i++){
   v4 a=get3(S->t+3*i-3),b=get3(S->t+3*i),kb=cross(a,b)*(2/(1+dot(a,b)));double V=.5*(S->rest[i-1]+S->rest[i]);
   double k1=.5*dot(kb,get3(S->m2+3*i-3)+get3(S->m2+3*i)),k2=-.5*dot(kb,get3(S->m1+3*i-3)+get3(S->m1+3*i)),k=root(k1*k1+k2*k2),sn,cs;
   S->kd[3*i]=k1;S->kd[3*i+1]=k2;S->kd[3*i+2]=S->tau[i];
   sincosOf(.5*S->tau[i],&sn,&cs);double kk=k/cs,g=kk>1e-12?2*atanOf(.5*kk)/(V*kk):1/V;
   S->kap[3*i]=k1/cs*g;S->kap[3*i+1]=k2/cs*g;S->kap[3*i+2]=S->tau[i]/V;
  }
  for(int i=s;i<e-1;i++)put3(S->aim+3*i,get3(S->x+3*i+3)-get3(S->x+3*i));
 }
 S->built=0;S->info[I_CLOSEST]=1e30;
}

// ---------------------------------------------------------------- one hair: forces and stiffness
INLINE void addOuter(v4*M,v4 a,v4 b){M[0]+=a*b[0];M[1]+=a*b[1];M[2]+=a*b[2];}
INLINE void addTile(M4*M,const v4*H,double s){M->c[0]+=H[0]*s;M->c[1]+=H[1]*s;M->c[2]+=H[2]*s;}
/* Elastic force (into f with minus dt) and stiffness blocks of one hair at the present shape.
   Equations: README "Rod". geo 1 keeps the part from the change of direction, geo 0 leaves it out. */
static void stiffness(Sim*S,int h,double geo,double*g){
 int s=S->start[h],n=S->start[h+1]-s;const double*x=S->x;(void)x;
 M4*A0=S->A0+s,*A1=S->A1+s,*A2=S->A2+s;
 __builtin_memset(A0,0,sizeof(M4)*n);__builtin_memset(A1,0,sizeof(M4)*n);__builtin_memset(A2,0,sizeof(M4)*n);
 for(int i=0;i<4*n;i++)g[i]=0;
 v4 I0=axis(0),I1=axis(1),I2=axis(2);
 for(int i=0;i<n-1;i++){
  int j=s+i;double l=S->len[j],k=S->bs[4*j+3],N=k*(l-S->rest[j]);v4 t=get3(S->t+3*j),H[3];
  double side=(geo>0||N>0)?N/l:0;v4 a=t*(k-side);
  H[0]=a*t[0]+I0*side;H[1]=a*t[1]+I1*side;H[2]=a*t[2]+I2*side;v4 F=t*N;
  double c=S->guide[j];
  if(c>0){H[0]+=I0*c;H[1]+=I1*c;H[2]+=I2*c;F+=(t*l-get3(S->aim+3*j))*c;}
  addTile(A0+i,H,1);addTile(A0+i+1,H,1);addTile(A1+i,H,-1);
  *(v4*)(g+4*i)-=F;*(v4*)(g+4*i+4)+=F;
 }
 for(int i=1;i<n-1;i++){
  int j=s+i;v4 te=get3(S->t+3*j-3),tf=get3(S->t+3*j),e1=get3(S->m1+3*j-3),f1=get3(S->m1+3*j),e2=get3(S->m2+3*j-3),f2=get3(S->m2+3*j);
  double ie=1/S->len[j-1],jf=1/S->len[j],chi=1+dot(te,tf);if(chi<1e-4)chi=1e-4;double ic=1/chi;
  v4 kb=cross(te,tf)*(2*ic),tt=(te+tf)*ic,d1=(e1+f1)*ic,d2=(e2+f2)*ic;
  double k1=.5*dot(kb,e2+f2),k2=-.5*dot(kb,e1+f1),B1=S->bs[4*j],B2=S->bs[4*j+1],C=S->bs[4*j+2];
  v4 p1=(cross(tf,d2)-tt*k1)*ie,r1=(-cross(te,d2)-tt*k1)*jf,p2=(-cross(tf,d1)-tt*k2)*ie,r2=(cross(te,d1)-tt*k2)*jf,p3=kb*(.5*ie),r3=kb*(.5*jf);
  double a1=-.5*dot(kb,e1),b1=-.5*dot(kb,f1),a2=-.5*dot(kb,e2),b2=-.5*dot(kb,f2);
  double g1=B1*(k1-S->kd[3*j]),g2=B2*(k2-S->kd[3*j+1]),g3=C*(S->tau[j]-S->kd[3*j+2]);
  v4 De=p1*g1+p2*g2+p3*g3,Df=r1*g1+r2*g2+r3*g3;De[3]=0;Df[3]=0;
  v4*G=(v4*)(g+4*i-4);G[0]-=De;G[1]+=De-Df;G[2]+=Df;
  g[4*i-1]+=g1*a1+g2*a2-g3;g[4*i+3]+=g1*b1+g2*b2+g3;
  v4 E[3]={{0}},F[3]={{0}},X[3]={{0}};
  addOuter(E,p1*B1,p1);addOuter(E,p2*B2,p2);addOuter(E,p3*C,p3);
  addOuter(F,r1*B1,r1);addOuter(F,r2*B2,r2);addOuter(F,r3*C,r3);
  addOuter(X,p1*B1,r1);addOuter(X,p2*B2,r2);addOuter(X,p3*C,r3);
  v4 ee=p1*(B1*a1)+p2*(B2*a2)-p3*C,ef=p1*(B1*b1)+p2*(B2*b2)+p3*C,fe=r1*(B1*a1)+r2*(B2*a2)-r3*C,ff=r1*(B1*b1)+r2*(B2*b2)+r3*C;
  double see=B1*a1*a1+B2*a2*a2+C,sff=B1*b1*b1+B2*b2*b2+C,sef=B1*a1*b1+B2*a2*b2-C;
  if(geo>0){
   g1*=geo;g2*=geo;g3*=geo;
   double sk=g1*k1+g2*k2,o=sk*ic;v4 y=d2*g1-d1*g2,Q=-cross(tf,y),R=cross(te,y),ze=(e2*g1-e1*g2),zf=(f2*g1-f1*g2),we=e1*g1+e2*g2,wf=f1*g1+f2*g2;
   double c1=ie*ie,c2=jf*jf,c3=ie*jf;v4 half=tt*sk;
   v4 ue=(half+Q)*c1,uf=(half+R)*c2,k4=kb*.25;
   addOuter(E,ue,tt);addOuter(E,tt,ue);addOuter(E,te*(o*c1),te);addOuter(E,k4*c1,ze-(te+tt)*g3);addOuter(E,(ze-(te+tt)*g3)*c1,k4);
   E[0]-=I0*(o*c1);E[1]-=I1*(o*c1);E[2]-=I2*(o*c1);
   addOuter(F,uf,tt);addOuter(F,tt,uf);addOuter(F,tf*(o*c2),tf);addOuter(F,k4*c2,zf-(tf+tt)*g3);addOuter(F,(zf-(tf+tt)*g3)*c2,k4);
   F[0]-=I0*(o*c2);F[1]-=I1*(o*c2);F[2]-=I2*(o*c2);
   addOuter(X,(half+Q)*c3,tt);addOuter(X,tt*c3,half+R);addOuter(X,te*(-o*c3),tf);addOuter(X,kb*(-.5*g3*c3),tt);
   v4 sw=(te*(g3*ic)-y)*c3; // [sw]x : column k is sw x axis k
   X[0]+=cross(sw,I0)-I0*(o*c3);X[1]+=cross(sw,I1)-I1*(o*c3);X[2]+=cross(sw,I2)-I2*(o*c3);
   ee+=(tt*(.5*dot(kb,we))-cross(tf,we)*ic)*ie;ef+=(tt*(.5*dot(kb,wf))-cross(tf,wf)*ic)*ie;
   fe+=(tt*(.5*dot(kb,we))+cross(te,we)*ic)*jf;ff+=(tt*(.5*dot(kb,wf))+cross(te,wf)*ic)*jf;
   see-=.5*dot(kb,ze);sff-=.5*dot(kb,zf);
  }
  v4 Xt[3];for(int k=0;k<3;k++)Xt[k]=(v4){X[0][k],X[1][k],X[2][k],0};
  M4*m0=A0+i-1,*c0=A0+i,*c2=A0+i+1,*m1=A1+i-1,*c1=A1+i,*m2=A2+i-1;
  addTile(m0,E,1);v4 z=-ee;m0->c[3]+=(v4){z[0],z[1],z[2],see};for(int k=0;k<3;k++)m0->c[k][3]+=z[k];
  z=ef-ff;for(int k=0;k<3;k++){c0->c[k]+=E[k]-X[k]-Xt[k]+F[k];c0->c[k][3]+=z[k];}c0->c[3]+=(v4){z[0],z[1],z[2],sff};
  addTile(c2,F,1);
  for(int k=0;k<3;k++){m1->c[k]+=Xt[k]-E[k];m1->c[k][3]-=ef[k];}z=ee-fe;m1->c[3]+=(v4){z[0],z[1],z[2],sef};
  for(int k=0;k<3;k++)c1->c[k]+=Xt[k]-F[k];c1->c[3]+=(v4){ff[0],ff[1],ff[2],0};
  for(int k=0;k<3;k++)m2->c[k]-=Xt[k];m2->c[3]+=(v4){fe[0],fe[1],fe[2],0};
 }
}
/* y = A x for one hair. */
static void product(Sim*S,int h,const double*x,double*y){
 int s=S->start[h],n=S->start[h+1]-s;const M4*A0=S->A0+s,*A1=S->A1+s,*A2=S->A2+s;
 for(int i=0;i<n;i++){
  v4 r=onto(A0+i,get4(x+4*i));
  if(i>0)r+=onto(A1+i-1,get4(x+4*i-4));if(i>1)r+=onto(A2+i-2,get4(x+4*i-8));
  if(i<n-1)r+=ontoFlipped(A1+i,get4(x+4*i+4));if(i<n-2)r+=ontoFlipped(A2+i,get4(x+4*i+8));
  *(v4*)(y+4*i)=r;
 }
}
INLINE v4 freeOf(const unsigned char*f){return (v4){!f[0],!f[1],!f[2],!f[3]};}
/* Splits A + W of one hair into its factors (block L D L'). Held unknowns are cut out. Returns 0 when not positive. */
static int factor(Sim*S,int h,int withW){
 int s=S->start[h],n=S->start[h+1]-s;const unsigned char*fix=S->fix+4*s;M4*Di=S->Di+s,*L1=S->L1+s,*L2=S->L2+s;
 M4 now=S->A0[s],next,sub=S->A1[s],after;
 v4 fr=freeOf(fix);for(int k=0;k<4;k++)now.c[k]*=fr*fr[k];
 if(n>1){v4 f1=freeOf(fix+4);for(int k=0;k<4;k++)sub.c[k]*=f1*fr[k];}
 next=S->A0[s+1];{v4 f1=freeOf(fix+4);for(int k=0;k<4;k++)next.c[k]*=f1*f1[k];}
 M4 sub1=n>2?S->A1[s+1]:(M4){{{0}}};if(n>2){v4 f1=freeOf(fix+4),f2=freeOf(fix+8);for(int k=0;k<4;k++)sub1.c[k]*=f2*f1[k];}
 for(int i=0;i<n;i++){
  if(withW&&S->mark[s+i])for(int k=0;k<4;k++)now.c[k]+=S->W[s+i].c[k];
  for(int k=0;k<4;k++)if(fix[4*i+k])now.c[k][k]+=1;
  if(!inverse(&now,Di+i,1e-300))return 0;
  if(i+1>=n)break;
  M4 far={{{0}}};fr=freeOf(fix+4*i);
  if(i+2<n){far=S->A2[s+i];v4 f2=freeOf(fix+4*i+8);for(int k=0;k<4;k++)far.c[k]*=f2*fr[k];after=S->A0[s+i+2];for(int k=0;k<4;k++)after.c[k]*=f2*f2[k];}
  L1[i]=times(&sub,Di+i);M4 st=flipped(&sub);
  M4 u=times(L1+i,&st);for(int k=0;k<4;k++)next.c[k]-=u.c[k];
  if(i+2<n){
   L2[i]=times(&far,Di+i);u=times(L2+i,&st);for(int k=0;k<4;k++)sub1.c[k]-=u.c[k];
   M4 ft=flipped(&far);u=times(L2+i,&ft);for(int k=0;k<4;k++)after.c[k]-=u.c[k];
   now=next;next=after;sub=sub1;
   if(i+3<n){sub1=S->A1[s+i+2];v4 f2=freeOf(fix+4*i+8),f3=freeOf(fix+4*i+12);for(int k=0;k<4;k++)sub1.c[k]*=f3*f2[k];}
  }else{now=next;}
 }
 return 1;
}
/* Solves with the factors; b holds the right side and then the answer. */
static void solve(Sim*S,int h,double*b){
 int s=S->start[h],n=S->start[h+1]-s;const M4*Di=S->Di+s,*L1=S->L1+s,*L2=S->L2+s;v4*x=(v4*)b,y1={0},y2={0};
 for(int i=0;i<n;i++){
  v4 r=x[i];if(i>0)r-=onto(L1+i-1,y1);if(i>1)r-=onto(L2+i-2,y2);
  y2=y1;y1=r;x[i]=r;
 }
 y1=y2=(v4){0};
 for(int i=n-1;i>=0;i--){
  v4 r=onto(Di+i,x[i]);
  if(i<n-1){M4 p={{L1[i].c[0]*y1,L1[i].c[1]*y1,L1[i].c[2]*y1,L1[i].c[3]*y1}};if(i<n-2){p.c[0]+=L2[i].c[0]*y2;p.c[1]+=L2[i].c[1]*y2;p.c[2]+=L2[i].c[2]*y2;p.c[3]+=L2[i].c[3]*y2;}
   p=flipped(&p);r-=(p.c[0]+p.c[1])+(p.c[2]+p.c[3]);}
  y2=y1;y1=r;x[i]=r;
 }
}
/* How easily each node gives way: diagonal of the inverse, taken from the factors (Takahashi). */
static void give(Sim*S,int h){
 int s=S->start[h],n=S->start[h+1]-s;const M4*Di=S->Di+s,*L1=S->L1+s,*L2=S->L2+s;
 M4 a={{{0}}},b={{{0}}},c={{{0}}}; // inverse blocks (i+1,i+1), (i+2,i+1), (i+2,i+2)
 for(int i=n-1;i>=0;i--){
  M4 d=Di[i],p={{{0}}},q={{{0}}};
  if(i<n-1){
   M4 bt=flipped(&b);p=times(&a,L1+i);if(i<n-2){M4 u=times(&bt,L2+i);for(int k=0;k<4;k++)p.c[k]+=u.c[k];}for(int k=0;k<4;k++)p.c[k]=-p.c[k];
   M4 lt=flipped(L1+i),u=times(&lt,&p);for(int k=0;k<4;k++)d.c[k]-=u.c[k];
   if(i<n-2){q=times(&b,L1+i);M4 v=times(&c,L2+i);for(int k=0;k<4;k++)q.c[k]=-(q.c[k]+v.c[k]);lt=flipped(L2+i);u=times(&lt,&q);for(int k=0;k<4;k++)d.c[k]-=u.c[k];}
  }
  M4 dt=flipped(&d);for(int k=0;k<4;k++)d.c[k]=(d.c[k]+dt.c[k])*.5;S->Z[s+i]=d;
  c=a;a=d;b=p; // next round: (i+1,i+1)=d, (i+2,i+1)=p, (i+2,i+2)=old a
 }
}

// ---------------------------------------------------------------- movers and holders
/* Where a point goes that is fixed to tool k, during this step. */
INLINE v4 follow(Sim*S,int k,v4 x,double dt,int turnOnly){
 const double*T=S->tool+TOOLS*k;v4 w=get3(T+T_TURN),c=turnOnly?(v4){0}:get3(T+T_CENTRE);double a=size(w);v4 r=x-c;
 if(a>0)r=turned(r,w*(1/a),a*dt);
 return turnOnly?r:c+get3(T+T_SHIFT)+r;
}
static void poses(Sim*S,double dt){
 for(int k=0;k<S->nt;k++){
  double*T=S->tool+TOOLS*k,s0,s1,c,om=2*PI*T[T_FREQUENCY];sincosOf(om*S->info[I_TIME]+T[T_PHASE],&s0,&c);sincosOf(om*(S->info[I_TIME]+dt)+T[T_PHASE],&s1,&c);
  put3(T+T_SHIFT,get3(T+T_VELOCITY)*dt+get3(T+T_SWING)*(s1-s0));
  put3(T+T_NEW0,follow(S,k,get3(T+T_P0),dt,0));put3(T+T_NEW1,follow(S,k,get3(T+T_P1),dt,T[T_KIND]==PLANE));
 }
}
/* Stores the start of the step and the speeds of everything that is held. */
static void begin(Sim*S,int from,int to,int wk){
 (void)wk;double dt=S->dt;
 for(int h=from;h<to;h++){
  int s=S->start[h],e=S->start[h+1];
  lay(S,h);
  for(int i=s;i<e;i++){
   for(int c=0;c<3;c++){S->x0[3*i+c]=S->x[3*i+c];S->v0[3*i+c]=S->v[3*i+c];S->m10[3*i+c]=S->m1[3*i+c];S->t0[3*i+c]=S->t[3*i+c];}
   S->spin0[i]=S->spin[i];S->tau0[i]=S->tau[i];S->did[i]=0;
   int k=S->hold[i];unsigned char*fix=S->fix+4*i;double*vh=S->vh+4*i;v4 v={0};
   fix[0]=fix[1]=fix[2]=k!=-1;if(k>=0)v=(follow(S,k,get3(S->x+3*i),dt,0)-get3(S->x+3*i))*(1/dt);put3(vh,v);
   k=S->holdSpin[i];fix[3]=k!=-1||i==e-1;vh[3]=0;
   if(i<e-1&&k>=0){
    if(S->hold[i]==k&&S->hold[i+1]==k){
     v4 t1=follow(S,k,get3(S->x+3*i+3),dt,0)-follow(S,k,get3(S->x+3*i),dt,0);t1=t1*(1/size(t1));
     v4 a=carried(get3(S->m1+3*i),get3(S->t+3*i),t1),b=follow(S,k,get3(S->m1+3*i),dt,1);
     vh[3]=atan2Of(dot(cross(a,b),t1),dot(a,b))/dt;
    }else vh[3]=dot(get3(S->tool+TOOLS*k+T_TURN),get3(S->t+3*i));
   }
   // First guess: the speeds of the last step.
   double*p=S->p+4*i;for(int c=0;c<3;c++)p[c]=fix[c]?vh[c]:S->v[3*i+c];p[3]=fix[3]?vh[3]:S->spin[i];
   for(int c=0;c<4;c++)S->q[4*i+c]=0;
  }
 }
}
/* Moves one hair to start + dt x speed and turns its second axis along. */
static void moveHair(Sim*S,int h){
 double dt=S->dt;int s=S->start[h],e=S->start[h+1];const double*q=S->q;
 for(int i=s;i<e;i++)for(int c=0;c<3;c++)S->x[3*i+c]=S->x0[3*i+c]+dt*q[4*i+c];
 for(int i=s;i<e-1;i++){
  v4 d=get3(S->x+3*i+3)-get3(S->x+3*i);double l=size(d);v4 t=d*(1/l),m=carried(get3(S->m1+3*i),get3(S->t+3*i),t);
  double turn=dt*q[4*i+3]-S->did[i];S->did[i]=dt*q[4*i+3];if(turn!=0)m=turned(m,t,turn);
  m=m-t*dot(m,t);m=m*(1/size(m));put3(S->t+3*i,t);S->len[i]=l;put3(S->m1+3*i,m);put3(S->m2+3*i,cross(t,m));
 }
 for(int i=s+1;i<e-1;i++)S->tau[i]=twistAt(S,i,S->tau[i]);
}
/* Equations of one hair for the speeds: A v = f + contact impulses. README "Time step". */
static void equations(Sim*S,int h,double geo){
 double dt=S->dt,in=S->P[INERTIA],dr=S->P[DRAG];int s=S->start[h],n=S->start[h+1]-s;double*f=S->f+4*s,*y=S->vr+4*s;
 stiffness(S,h,geo,f);
 if(S->newton>0)product(S,h,S->q+4*s,y);
 double dt2=dt*dt;
 for(int i=0;i<n;i++){
  int j=s+i;double m=S->mass[j],J=S->spinMass[j];
  for(int c=0;c<4;c++){
   double push=c<3?dt*(S->load[3*j+c]+m*S->P[GRAVITY_X+c])+in*m*S->v0[3*j+c]:in*J*S->spin0[j];
   f[4*i+c]=push-dt*f[4*i+c]+(S->newton>0?dt2*y[4*i+c]:0);
  }
  for(int c=0;c<4;c++){S->A0[j].c[c]*=dt2;S->A1[j].c[c]*=dt2;S->A2[j].c[c]*=dt2;}
  double d=m*(in+dt*dr)+dt*S->brake[j];for(int c=0;c<3;c++)S->A0[j].c[c][c]+=d;S->A0[j].c[3][3]+=J*(in+dt*dr)+(i==n-1?1:0);
 }
 // What the held places add to the right side of their free neighbours.
 for(int i=0;i<n;i++){
  const unsigned char*fi=S->fix+4*(s+i);if(!(fi[0]|fi[1]|fi[2]|fi[3]))continue;
  v4 g={fi[0]?S->vh[4*(s+i)]:0,fi[1]?S->vh[4*(s+i)+1]:0,fi[2]?S->vh[4*(s+i)+2]:0,fi[3]?S->vh[4*(s+i)+3]:0};
  if(g[0]==0&&g[1]==0&&g[2]==0&&g[3]==0)continue;
  v4 o[5];o[2]=onto(S->A0+s+i,g);if(i+1<n)o[3]=onto(S->A1+s+i,g);if(i+2<n)o[4]=onto(S->A2+s+i,g);if(i>0)o[1]=ontoFlipped(S->A1+s+i-1,g);if(i>1)o[0]=ontoFlipped(S->A2+s+i-2,g);
  for(int k=-2;k<=2;k++)if(i+k>=0&&i+k<n)for(int c=0;c<4;c++)if(!S->fix[4*(s+i+k)+c])f[4*(i+k)+c]-=o[k+2][c];
 }
}
static void setUp(Sim*S,int from,int to,int wk){(void)wk;for(int h=from;h<to;h++){if(S->newton>0)moveHair(S,h);equations(S,h,S->geo);}}

// ---------------------------------------------------------------- who is near whom
INLINE double unit1(double x){return x<0?0:x>1?1:x;}
/* Nearest points of two edges p + u d1 and q + v d2, u and v from 0 to 1 (v free for an endless cylinder).
   Edges that lie side by side meet in the middle of their common part. */
static void nearest(v4 p,v4 d1,v4 q,v4 d2,int endless,double*u,double*v){
 v4 r=p-q;double a=dot(d1,d1),e=dot(d2,d2),c=dot(d1,r),f=dot(d2,r),b=dot(d1,d2);
 if(e<=1e-30){*v=0;*u=unit1(-c/a);return;}
 double D=a*e-b*b,s,t;
 if(D>1e-8*a*e)s=unit1((b*f-c*e)/D);
 else if(endless)s=.5;
 else{double g=-c/a,k=(b-c)/a,lo=larger(0,smaller(g,k)),hi=smaller(1,larger(g,k));s=lo<=hi?.5*(lo+hi):unit1(.5*(g+k));}
 t=(b*s+f)/e;
 if(!endless){if(t<0){t=0;s=unit1(-c/a);}else if(t>1){t=1;s=unit1((b-c)/a);}}
 *u=s;*v=t;
}
/* Half width of a hair in direction n: support function of its elliptical section, round at the ends. */
INLINE double halfWidth(Sim*S,int e,v4 n){
 double a=S->ha[e]*dot(n,get3(S->m1+3*e)),b=S->hb[e]*dot(n,get3(S->m2+3*e)),c=dot(n,get3(S->t+3*e));return root(a*a+b*b+S->ha[e]*S->hb[e]*c*c);
}
/* Borders that wrap round: how far hair b has to be moved so that its copy nearest to edge a is met.
   No near pair is ever half a patch apart, so the answer is always clear. */
INLINE v4 copyOf(Sim*S,int a,int b){
 v4 s={0};
 for(int c=0;c<3;c++){double w=S->P[WRAP_X+c];if(w>0)s[c]=w*__builtin_floor((.5*(S->x[3*a+c]+S->x[3*a+3+c]-S->x[3*b+c]-S->x[3*b+3+c]))/w+.5);}
 return s;
}
INLINE int wraps(Sim*S){return S->P[WRAP_X]>0||S->P[WRAP_Y]>0||S->P[WRAP_Z]>0;}
INLINE unsigned bucket(int x,int y,int z,int cells){return ((unsigned)x*73856093u^(unsigned)y*19349663u^(unsigned)z*83492791u)&(unsigned)(cells-1);}
/* Near edges of every edge. Of two edges the one that looks further finds the pair (with the same look the one with
   the lower number), so a few fast places do not make the list long for all the others. */
static void pairsOf(Sim*S,int from,int to,int wk){
 (void)wk;int fill=S->base,round=wraps(S);
 for(int i=from;i<to;i++){
  int n=0,*out=fill?S->found+S->cnt[i]:0;double mine=S->look[i];
  if(mine>0){
   v4 p=get3(S->x+3*i),d1=get3(S->x+3*i+3)-p;double wi=larger(S->ha[i],S->hb[i]);int lo[3],hi[3];
   for(int c=0;c<3;c++){int r=1+(int)((S->reach+2*mine)*S->per[c]*(1-1e-12));lo[c]=-r;hi[c]=r;if(S->P[WRAP_X+c]>0&&2*r+1>S->across[c]){lo[c]=0;hi[c]=S->across[c]-1;}}
   for(int z=lo[2];z<=hi[2];z++)for(int y=lo[1];y<=hi[1];y++)for(int x=lo[0];x<=hi[0];x++){
    int cell[3]={S->cell3[3*i]+x,S->cell3[3*i+1]+y,S->cell3[3*i+2]+z};
    if(round)for(int c=0;c<3;c++)if(S->P[WRAP_X+c]>0){int m=cell[c]%S->across[c];cell[c]=m<0?m+S->across[c]:m;}
    unsigned b=bucket(cell[0],cell[1],cell[2],S->cells);
    for(int k=S->cellHead[b];k<S->cellHead[b+1];k++){
     int j=S->cellList[k];double his=S->look[j];if(j==i||his>mine||(his==mine&&j<i)||S->cell3[3*j]!=cell[0]||S->cell3[3*j+1]!=cell[1]||S->cell3[3*j+2]!=cell[2])continue;
     if(S->hairOf[j]==S->hairOf[i]&&(S->P[SELF_SKIP]<0||(j>i?j-i:i-j)<=(int)S->P[SELF_SKIP]))continue;
     v4 q=get3(S->x+3*j),d2=get3(S->x+3*j+3)-q;if(round)q+=copyOf(S,i,j);double u,v;nearest(p,d1,q,d2,0,&u,&v);
     v4 d=p+d1*u-q-d2*v;double lim=wi+larger(S->ha[j],S->hb[j])+mine+his;if(dot(d,d)>=lim*lim)continue;
     if(fill)out[n]=j;
     n++;
    }
   }
  }
  if(!fill)S->cnt[i]=n;
 }
}
static int toolNear(Sim*S,int k,int i,double*gap){
 const double*T=S->tool+TOOLS*k;int kind=(int)T[T_KIND];v4 p=get3(S->x+3*i),q=get3(T+T_P0);
 if(kind==PLANE){*gap=dot(p-q,get3(T+T_P1));return 1;}
 if(i+1>=S->nn||S->hairOf[i+1]!=S->hairOf[i])return 0;
 double u,v;v4 d1=get3(S->x+3*i+3)-p,d2=kind==SPHERE?(v4){0}:get3(T+T_P1)-q;nearest(p,d1,q,d2,kind==CYLINDER,&u,&v);
 *gap=size(p+d1*u-q-d2*v)-T[T_RADIUS];return 1;
}
/* Puts n pairs in order by a and then by b (two passes of counting, the second keeps the order of the first). */
static void inOrder(int*a,int*b,int n,int top){
 int*at=take(sizeof(int)*(top+2)),*c=take(sizeof(int)*(n+1)),*d=take(sizeof(int)*(n+1));
 for(int turn=0;turn<2;turn++){
  const int*x=turn?c:a,*y=turn?d:b,*key=turn?x:y;int*u=turn?a:c,*v=turn?b:d;
  for(int k=0;k<=top;k++)at[k]=0;
  for(int k=0;k<n;k++)at[key[k]+1]++;
  for(int k=0;k<top;k++)at[k+1]+=at[k];
  for(int k=0;k<n;k++){int o=at[key[k]]++;u[o]=x[k];v[o]=y[k];}
 }
 drop(at);drop(c);drop(d);
}
/* New list of near pairs. The forces of pairs that were in the old list are kept. */
static void neighbours(Sim*S){
 int nn=S->nn;double most=0,wide=0,low=.5*S->P[SKIN],high=5*S->P[SKIN],top=low;
 // An edge looks three steps ahead, as fast as its nodes are now or were in a try that failed.
 for(int i=0;i<nn;i++){double way=size(get3(S->p+4*i))*S->dt;S->went[i]=S->failed?larger(way,S->went[i]):way;S->room[i]=high;S->look[i]=0;}
 for(int i=0;i+1<nn;i++)if(S->hairOf[i]==S->hairOf[i+1]){
  most=larger(most,S->len[i]);wide=larger(wide,larger(S->ha[i],S->hb[i]));
  double l=smaller(high,larger(low,3*larger(S->went[i],S->went[i+1])));S->look[i]=l;top=larger(top,l);S->room[i]=smaller(S->room[i],l);S->room[i+1]=smaller(S->room[i+1],l);
 }
 double pace=0;
 for(int k=0;k<S->nt;k++){const double*T=S->tool+TOOLS*k;if(T[T_KIND]>0){v4 a=get3(T+T_NEW0)-get3(T+T_P0),b=get3(T+T_NEW1)-get3(T+T_P1);double w=T[T_KIND]==PLANE?10:1;pace=larger(pace,root(larger(dot(a,a),w*w*dot(b,b))));}}
 S->toolLook=smaller(high,larger(low,3*pace));S->skinNow=2*top;S->reach=most+2*wide;double inv=1/(S->reach+2*low);
 for(int c=0;c<3;c++){double w=S->P[WRAP_X+c];S->per[c]=inv;if(w>0){S->across[c]=(int)__builtin_floor(w*inv);if(S->across[c]<3)S->across[c]=3;S->per[c]=S->across[c]/w;}}
 for(int k=0;k<=S->cells;k++)S->cellHead[k]=0;
 for(int i=0;i<nn;i++){S->cellOf[i]=-1;if(i+1<nn&&S->hairOf[i]==S->hairOf[i+1]){
  for(int c=0;c<3;c++)S->cell3[3*i+c]=(int)__builtin_floor(.5*(S->x[3*i+c]+S->x[3*i+3+c])*S->per[c]);
  for(int c=0;c<3;c++)if(S->P[WRAP_X+c]>0){int m=S->cell3[3*i+c]%S->across[c];S->cell3[3*i+c]=m<0?m+S->across[c]:m;}
  S->cellOf[i]=(int)bucket(S->cell3[3*i],S->cell3[3*i+1],S->cell3[3*i+2],S->cells);S->cellHead[S->cellOf[i]+1]++;}}
 for(int k=0;k<S->cells;k++)S->cellHead[k+1]+=S->cellHead[k];
 for(int i=nn-1;i>=0;i--)if(S->cellOf[i]>=0)S->cellList[--S->cellHead[S->cellOf[i]+1]]=i;
 // The loop above moved every head one bucket back: head[b+1] is now the start of bucket b.
 for(int k=0;k<S->cells;k++)S->cellHead[k]=S->cellHead[k+1];
 {int total=0;for(int i=0;i<nn;i++)if(S->cellOf[i]>=0)total++;S->cellHead[S->cells]=total;}
 S->base=0;each(S,pairsOf,nn,256);
 int total=0;for(int i=0;i<nn;i++){int c=S->cnt[i];S->cnt[i]=total;total+=c;}S->cnt[nn]=total;
 S->found=take(sizeof(int)*(total+1));S->base=1;each(S,pairsOf,nn,256);
 int tools=0;double g;
 for(int k=0;k<S->nt;k++)if(S->tool[TOOLS*k]>0)for(int i=0;i<nn;i++)if(S->hairOf[i]+1!=(int)S->tool[TOOLS*k+T_THROUGH]&&toolNear(S,k,i,&g)&&g<wide+S->room[i]+S->toolLook)tools++;
 int all=total+tools,oldN=S->np,*oa=S->pa,*ob=S->pb,*os=S->ps;double*or=S->pr;
 int cap=all+all/4+64;S->pa=take(sizeof(int)*cap);S->pb=take(sizeof(int)*cap);S->ps=take(sizeof(int)*cap);S->pr=take(sizeof(double)*3*cap);
 for(int i=0;i<nn;i++)for(int k=S->cnt[i];k<S->cnt[i+1];k++){int j=S->found[k];S->pa[k]=j<i?j:i;S->pb[k]=j<i?i:j;}
 drop(S->found);S->found=0;inOrder(S->pa,S->pb,total,nn);
 S->npTool=total;int at=total;
 for(int k=0;k<S->nt;k++)if(S->tool[TOOLS*k]>0)for(int i=0;i<nn;i++)if(S->hairOf[i]+1!=(int)S->tool[TOOLS*k+T_THROUGH]&&toolNear(S,k,i,&g)&&g<wide+S->room[i]+S->toolLook){S->pa[at]=i;S->pb[at]=-1-k;at++;}
 S->np=all;
 int o=0;for(int k=0;k<all;k++){
  while(o<oldN){int hair=ob[o]>=0,mine=S->pb[k]>=0;int less=hair!=mine?hair>mine:hair?(oa[o]<S->pa[k]||(oa[o]==S->pa[k]&&ob[o]<S->pb[k])):(ob[o]>S->pb[k]||(ob[o]==S->pb[k]&&oa[o]<S->pa[k]));if(less)o++;else break;}
  if(o<oldN&&oa[o]==S->pa[k]&&ob[o]==S->pb[k]){S->ps[k]=os[o];for(int c=0;c<3;c++)S->pr[3*k+c]=or[3*o+c];}
 }
 drop(oa);drop(ob);drop(os);drop(or);
 if(cap>S->capP){drop(S->con);drop(S->act);drop(S->ord);drop(S->colourOf);S->capP=cap;S->con=take(sizeof(Contact)*cap);S->act=take(sizeof(int)*cap);S->ord=take(sizeof(int)*cap);S->colourOf=take(sizeof(int)*cap);if(!S->colourStart)S->colourStart=take(sizeof(int)*70);}
 for(int i=0;i<3*nn;i++)S->xl[i]=S->x[i];
 for(int k=0;k<S->nt;k++)for(int c=0;c<6;c++)S->tl[6*k+c]=S->tool[TOOLS*k+T_P0+c];
 S->built=1;S->info[I_BUILDS]++;S->info[I_PAIRS]=all;
}
/* Largest way of a node or tool since the list was made, over the way that the list allows. Up to 1 no pair is missing.
   ahead 1 counts the way of this step too, at the speeds of the first guess. */
static double strayed(Sim*S,int ahead){
 double m=0,g=0;
 for(int i=0;i<S->nn;i++){v4 d=get3(S->x+3*i)-get3(S->xl+3*i);double w=size(d);if(ahead)w+=size(get3(S->p+4*i))*S->dt;w/=S->room[i];if(!(w<=m))m=w;}
 for(int k=0;k<S->nt;k++){const double*T=S->tool+TOOLS*k;if(T[T_KIND]<=0)continue;
  v4 a=get3(T+T_NEW0)-get3(S->tl+6*k),b=get3(T+T_NEW1)-get3(S->tl+6*k+3);double w=T[T_KIND]==PLANE?10:1;g=larger(g,larger(dot(a,a),w*w*dot(b,b)));}
 return larger(m,root(g)/S->toolLook);
}

// ---------------------------------------------------------------- contacts
/* Geometry of every near pair at the present shape; decides which ones take part. README "Contact". */
static void meet(Sim*S,int from,int to,int wk){
 (void)wk;double dt=S->dt;int it=S->newton;
 for(int k=from;k<to;k++){
  Contact*C=S->con+k;int a=S->pa[k],b=S->pb[k],ea=S->start[S->hairOf[a]+1];v4 n,vt={0},tb={0};double gap,wide,rb=0,sa,sb=0;
  if(it==0){C->on=0;C->r=(v4){0};C->a=a;C->b=b;}
  if(b>=0){
   v4 p=get3(S->x+3*a),d1=get3(S->x+3*a+3)-p,q=get3(S->x+3*b),d2=get3(S->x+3*b+3)-q;if(wraps(S))q+=copyOf(S,a,b);nearest(p,d1,q,d2,0,&sa,&sb);
   v4 d=p+d1*sa-q-d2*sb;double dist=size(d);if(it==0){C->start=dist;C->wide=larger(S->ha[a],S->hb[a])+larger(S->ha[b],S->hb[b]);C->thin=smaller(S->ha[a],S->hb[a])+smaller(S->ha[b],S->hb[b]);C->clear=1e30;}
   if((sa>=1&&a+2<ea)||(sb>=1&&b+2<S->start[S->hairOf[b]+1])){C->on=0;continue;} // the next edge has this place at its start
   if(dist>1e-12)n=d*(1/dist);else{n=cross(d1,d2);double l=size(n);n=l>0?n*(1/l):axis(2);}
   double ra=halfWidth(S,a,n);rb=halfWidth(S,b,n);gap=dist-ra-rb;wide=ra+rb;tb=get3(S->t+3*b);if(it==0)C->clear=gap;
   if(gap>S->skinNow&&!C->on)continue;
   C->mu=root(S->mat[MATS*S->hairOf[a]+MAT_MU]*S->mat[MATS*S->hairOf[b]+MAT_MU]);C->da=S->mat[MATS*S->hairOf[a]+MAT_SCALES];C->db=S->mat[MATS*S->hairOf[b]+MAT_SCALES];
  }else{
   int j=-1-b;const double*T=S->tool+TOOLS*j;int kind=(int)T[T_KIND];v4 p,o=get3(T+T_NEW0),z;double ra;
   if(kind==PLANE){
    n=get3(T+T_NEW1);p=get3(S->x+3*a);sa=0;if(a==ea-1){C->a=a=a-1;sa=1;}
    ra=halfWidth(S,a,n);gap=dot(p-o,n)-ra;z=p-n*ra;
   }else{
    v4 p0=get3(S->x+3*a),d1=get3(S->x+3*a+3)-p0,d2=kind==SPHERE?(v4){0}:get3(T+T_NEW1)-o;double v;nearest(p0,d1,o,d2,kind==CYLINDER,&sa,&v);
    if(sa>=1&&a+2<ea){C->on=0;C->start=1e30;C->wide=1;continue;}
    p=p0+d1*sa;v4 d=p-o-d2*v;double dist=size(d);n=dist>1e-12?d*(1/dist):axis(2);ra=halfWidth(S,a,n);gap=dist-T[T_RADIUS]-ra;z=p-n*ra;
   }
   wide=2*ra;if(it==0){C->start=gap;C->wide=wide;}
   // Speed of the tool where it touches: the point that arrives there at the end of the step.
   v4 w=get3(T+T_TURN);double ang=size(w);v4 r=z-get3(T+T_CENTRE)-get3(T+T_SHIFT);if(ang>0)r=turned(r,w*(1/ang),-ang*dt);
   vt=(z-(r+get3(T+T_CENTRE)))*(1/dt);C->mu=T[T_MU];C->da=S->mat[MATS*S->hairOf[a]+MAT_SCALES]*T[T_SCALES];C->db=0;C->stick=dot(vt,n);
  }
  double ra=wide-rb;if(b<0)ra=.5*wide;
  const double*P=S->P,*q=it==0?S->p:S->q;
  v4 va=get4(q+4*a)*(1-sa)+get4(q+4*a+4)*sa;if(b>=0)va-=get4(q+4*b)*(1-sb)+get4(q+4*b+4)*sb;
  double un=dot(va,n),small=.05*wide;v4 kept=get3(S->pr+3*k);int held=dot(kept,kept)>0;
  int on=it==0?(gap<small||gap+un*dt<small||(held&&gap<.2*wide)):(C->on||gap<small);
  if(!on)continue;
  if(!C->on){C->on=1;C->r=kept*dt;double rn=dot(C->r,n);if(rn<=0)C->r=(v4){0};}
  C->sa=sa;C->sb=sb;C->n=n;C->gap=gap;C->ta=get3(S->t+3*a);C->tb=tb;double rub=P[SPIN_RUB];
  C->ca=cross(C->ta,n)*(-ra*rub);C->cb=b>=0?cross(tb,n)*(-rb*rub):(v4){0};C->vt=vt-n*dot(vt,n);
  C->bias=(gap<0?P[PUSH]*gap:gap)/dt-(it==0?0:un);C->u=va+C->ca*q[4*a+3]-(b>=0?C->cb*0:C->vt);C->u[3]=0;if(b>=0)C->u+=C->cb*q[4*b+3];C->u[3]=0;
  if(it==0)C->sticky=S->ps[k];if(S->ps[k]==2)C->mu*=P[KINETIC];
  if(P[LIGHT]>0){double N=larger(dot(kept,n),5e-6);if(N<1e-3)C->mu*=expOf(P[LIGHT]*logOf(1e-3/N));}
  if(b>=0)C->stick=(P[ADHESION]>0&&gap<.05*wide)?P[ADHESION]*dt:0;
 }
}
/* The exact Coulomb answer for one touching place (11-compute "Friction step"), with one weight across
   the contact (sn) and one along it (st). */
INLINE void touch(Sim*S,Contact*C){
 v4*pa=(v4*)(S->p+4*C->a),*pb=0;double sa=C->sa,sb=C->sb;v4 n=C->n;
 v4 u=pa[0]*(1-sa)+pa[1]*sa+C->ca*pa[0][3];
 if(C->b>=0){pb=(v4*)(S->p+4*C->b);u+=C->cb*pb[0][3]-pb[0]*(1-sb)-pb[1]*sb;}else u-=C->vt;
 u[3]=0;C->u=u;
 double un=dot(u,n),rn=dot(C->r,n),sn=C->sn,st=C->st;v4 fT=(u-n*un)-(C->r-n*rn)*st,r={0};double fn=un+C->bias-sn*rn;
 if(fn<0){
  double N=-fn/sn,f=size(fT),mu=C->mu;
  if(f>0){
   if(C->da+C->db>0){double g=(C->da*dot(fT,C->ta)-C->db*dot(fT,C->tb))/f,most=larger(C->da,C->db);mu*=1+(g>most?most:g<-most?-most:g);}
   double lim=mu*N*st;r=n*N-fT*(f<=lim?1/st:mu*N/f);C->sticky=f<=lim?1:2;
  }else{r=n*N;C->sticky=1;}
 }else C->sticky=0;
 v4 d=r-C->r;C->r=r;d[3]=0;
 const M4*ia=S->IW+C->a;v4 e=onto(ia,d*(1-sa));e[3]=ia->c[3][3]*dot(C->ca,d);pa[0]+=e;e=onto(ia+1,d*sa);e[3]=0;pa[1]+=e;
 if(pb){const M4*ib=S->IW+C->b;e=onto(ib,d*-(1-sb));e[3]=ib->c[3][3]*dot(C->cb,d);pb[0]+=e;e=onto(ib+1,d*-sb);e[3]=0;pb[1]+=e;}
}
static void sweep(Sim*S,int from,int to,int wk){(void)wk;const int*o=S->ord+S->base;for(int k=from;k<to;k++)touch(S,S->con+o[k]);}
/* How much the relative speed of a place changes per impulse, for the copies of the speeds:
   across the contact and along it (the larger of the two ways), each made safe for their mixing. */
static void weigh(Sim*S,int from,int to,int wk){
 (void)wk;
 for(int k=from;k<to;k++){
  Contact*C=S->con+S->act[k];M4 g={{{0}}};
  for(int side=0;side<(C->b>=0?2:1);side++){
   const M4*w=S->IW+(side?C->b:C->a);double q=side?C->sb:C->sa,b0=(1-q)*(1-q),b1=q*q;v4 c=side?C->cb:C->ca;double o=w->c[3][3];
   for(int j=0;j<3;j++)g.c[j]+=w[0].c[j]*b0+w[1].c[j]*b1+c*(o*c[j]);
  }
  v4 n=C->n,x=cross(n,axis(absolute(n[0])<.6?0:1));x=x*(1/size(x));v4 y=cross(n,x),gn=onto(&g,n),gx=onto(&g,x),gy=onto(&g,y);
  double nn=dot(n,gn),nx=dot(x,gn),ny=dot(y,gn),xx=dot(x,gx),yy=dot(y,gy),xy=dot(x,gy),mix=root(nx*nx+ny*ny),mid=.5*(xx+yy),dif=.5*(xx-yy);
  C->sn=nn+mix;C->st=mid+root(dif*dif+xy*xy)+mix;if(!(C->sn>1e-300)){C->sn=C->st=1e-300;C->mu=0;C->bias=1e300;}
 }
}
/* Weight that a touching place wants for the copies of its nodes. A place that stays closed converges fast with a
   large weight, a place that slides with one near friction / speed (11-compute, outer loop; own choice of the size). */
static void wish(Sim*S,int from,int to,int wk){
 (void)wk;const int*o=S->ord+S->base;
 for(int k=from;k<to;k++){
  Contact*C=S->con+o[k];v4 n=C->n;double zn=0,zt=0;
  for(int side=0;side<(C->b>=0?2:1);side++){const M4*z=S->Z+(side?C->b:C->a);double q=side?C->sb:C->sa;for(int j=0;j<2;j++)if(!S->fix[4*((side?C->b:C->a)+j)]){double b=j?q:1-q,a=dot(n,onto(z+j,n));zn+=b*a;zt+=b*.5*(z[j].c[0][0]+z[j].c[1][1]+z[j].c[2][2]-a);}}
  if(zn<=0)continue;
  double N=dot(C->r,n),wn=(N>0?8:C->gap<.02*C->wide?2:.3)/zn,wt=(C->sticky==1?8:1)/zt;
  if(C->sticky==2&&N>0){v4 u=C->u;double t=size(u-n*dot(u,n));wt=C->mu*N/larger(t,1e-300);wt=smaller(8/zt,larger(.02/zt,wt));}
  M4 w;for(int c=0;c<3;c++){w.c[c]=n*(n[c]*(wn-wt));w.c[c][c]+=wt;}
  for(int side=0;side<(C->b>=0?2:1);side++){
   int e=side?C->b:C->a;double q=side?C->sb:C->sa;M4*W=S->W+e;for(int c=0;c<3;c++){W[0].c[c]+=w.c[c]*(1-q);W[1].c[c]+=w.c[c]*q;}
   if(!S->fix[4*e+3]&&dot(side?C->cb:C->ca,side?C->cb:C->ca)>0)W[0].c[3][3]=2/S->Z[e].c[3][3];
  }
 }
}
/* Adds the kept impulses to the nodes (colour by colour, so no two threads meet). */
static void spread(Sim*S,int from,int to,int wk){
 (void)wk;const int*o=S->ord+S->base;
 for(int k=from;k<to;k++){
  Contact*C=S->con+o[k];double sa=C->sa,sb=C->sb;v4 r=C->r;if(C->b>=0&&C->stick>0)r-=C->n*C->stick;v4*h=(v4*)(S->h+4*C->a);
  v4 e=r*(1-sa);e[3]=dot(C->ca,r);h[0]+=e;e=r*sa;e[3]=0;h[1]+=e;
  if(C->b>=0){h=(v4*)(S->h+4*C->b);e=r*-(1-sb);e[3]=dot(C->cb,r);h[0]+=e;e=r*-sb;e[3]=0;h[1]+=e;}
 }
}
static void perColour(Sim*S,Job job){for(int c=0;c<S->nc;c++){S->base=S->colourStart[c];each(S,job,S->colourStart[c+1]-S->base,c==63?1<<30:96);}}
/* Lists the places that take part and gives colours: places of one colour share no node. */
static void sortContacts(Sim*S){
 int na=0,nc=0,count[65]={0};for(int k=0;k<S->np;k++)if(S->con[k].on)S->act[na++]=k;S->na=na;
 for(int k=0;k<na;k++){Contact*C=S->con+S->act[k];S->used[C->a]=S->used[C->a+1]=0;if(C->b>=0)S->used[C->b]=S->used[C->b+1]=0;}
 for(int k=0;k<na;k++){
  Contact*C=S->con+S->act[k];uint64_t m=S->used[C->a]|S->used[C->a+1];if(C->b>=0)m|=S->used[C->b]|S->used[C->b+1];
  uint64_t f=~m&0x7fffffffffffffffull;int c=f?__builtin_ctzll(f):63;uint64_t bit=1ull<<c;
  if(c<63){S->used[C->a]|=bit;S->used[C->a+1]|=bit;if(C->b>=0){S->used[C->b]|=bit;S->used[C->b+1]|=bit;}}
  S->colourOf[k]=c;count[c]++;if(c>=nc)nc=c+1;
 }
 S->nc=nc;S->colourStart[0]=0;for(int c=0;c<nc;c++)S->colourStart[c+1]=S->colourStart[c]+count[c];
 int at[65];for(int c=0;c<nc;c++)at[c]=S->colourStart[c];for(int k=0;k<na;k++)S->ord[at[S->colourOf[k]]++]=S->act[k];
}
/* Turns the wished weights of one hair into weights and their inverse; held nodes get none. */
static void weights(Sim*S,int h,double more){
 for(int j=S->start[h];j<S->start[h+1];j++)if(S->mark[j]){
  M4*W=S->W+j,*V=S->IW+j;for(int c=0;c<4;c++)W->c[c]*=more;
  double low=1e-6*(W->c[0][0]+W->c[1][1]+W->c[2][2]);M4 w=*W;*V=(M4){{{0}}};double spin=w.c[3][3];
  if(S->fix[4*j]||!(low>0)){for(int c=0;c<3;c++)W->c[c]=(v4){0};}
  else{for(int c=0;c<3;c++){W->c[c][c]+=low;w.c[c][c]+=low;w.c[c][3]=0;}w.c[3]=(v4){0,0,0,1};inverse(&w,V,1e-300);}
  W->c[3]=(v4){0,0,0,S->fix[4*j+3]?0:spin};V->c[3]=(v4){0,0,0,W->c[3][3]>0?1/spin:0};
 }
}
/* Factors every hair without contact. The outer loop only settles when the stiffness itself is positive, with or
   without the weights; where it is not, the part from the change of direction is left out for this round.
   Hairs that touch nothing are solved at once. */
static void prepare(Sim*S,int from,int to,int wk){
 (void)wk;
 for(int h=from;h<to;h++){
  int s=S->start[h],n=S->start[h+1]-s,any=0;for(int j=s;j<s+n;j++)any|=S->mark[j];S->touched[h]=(unsigned char)any;S->hres[h]=0;
  if(S->newton==0)S->hprim[h]=0;
  if(!factor(S,h,0)){equations(S,h,0);S->hres[h]=1;factor(S,h,0);}
  if(any&&S->hprim[h]==0){give(S,h);S->hprim[h]=1;}
  if(!any){double*b=S->scratch[wk];for(int k=0;k<4*n;k++)b[k]=S->fix[4*s+k]?S->vh[4*s+k]:S->f[4*s+k];solve(S,h,b);for(int k=0;k<4*n;k++)S->q[4*s+k]=b[k];}
 }
}
static void prepareTouched(Sim*S,int from,int to,int wk){
 (void)wk;for(int h=from;h<to;h++){S->hres[h]=0;if(!S->touched[h])continue;weights(S,h,S->rho[h]);factor(S,h,1);}
}
/* One round of the outer loop for the touched hairs: books the last sweeps, then solves the hair. */
static void outer(Sim*S,int from,int to,int wk){
 double*b=S->scratch[wk],al=S->P[RELAX],dt=S->dt;
 for(int h=from;h<to;h++){
  if(!S->touched[h]){S->hres[h]=0;continue;}
  int s=S->start[h],n=S->start[h+1]-s;
  if(S->base>=0){
   double most=0,pr=0,du=0;
   for(int j=s;j<s+n;j++)if(S->mark[j]){
    v4 p=get4(S->p+4*j);const M4*W=S->W+j;*(v4*)(S->h+4*j)+=onto(W,p-get4(S->vr+4*j));
    v4 e=get4(S->q+4*j)-p,g=p-get4(S->pold+4*j);double x=dot(e,e),y=dot(g,g);most=larger(most,larger(x,y));v4 we=e*onto(W,e),wg=g*onto(W,g);pr+=we[0]+we[1]+we[2]+we[3];du+=wg[0]+wg[1]+wg[2]+wg[3];
   }
   S->hres[h]=root(most)*dt;
   if(S->adapt&&S->hres[h]>.1*S->P[OUTER_TOL]){double r=root((pr+1e-300)/(du+1e-300));if(r>2.5||r<.4){r=r>4?4:r<.25?.25:r;double to2=smaller(1e3,larger(1e-3,S->rho[h]*r));r=to2/S->rho[h];S->rho[h]=to2;weights(S,h,r);factor(S,h,1);}}
  }
  for(int j=0;j<n;j++){int k=4*(s+j);v4 r=get4(S->f+k)+get4(S->h+k);if(S->mark[s+j])r+=onto(S->W+s+j,get4(S->p+k));*(v4*)(b+4*j)=r;for(int c=0;c<4;c++)if(S->fix[k+c])b[4*j+c]=S->vh[k+c];}
  solve(S,h,b);
  for(int j=0;j<n;j++){int k=4*(s+j);v4 v=get4(b+4*j);*(v4*)(S->q+k)=v;if(S->mark[s+j]){v4 p=get4(S->p+k);*(v4*)(S->pold+k)=p;v=v*al+p*(1-al);*(v4*)(S->p+k)=v;*(v4*)(S->vr+k)=v;}}
 }
}
static void contactLoop(Sim*S){
 int most=(int)S->P[OUTERS],sweeps=(int)S->P[SWEEPS],k;double tol=S->P[OUTER_TOL],left=0;
 for(int j=0;j<S->nn;j++)if(S->mark[j])S->W[j]=(M4){{{0}}};
 perColour(S,wish);each(S,prepareTouched,S->nh,2);
 each(S,weigh,S->na,512);
 for(int i=0;i<4*S->nn;i++)S->h[i]=0;perColour(S,spread);
 for(k=0;;k++){
  S->base=k==0?-1:0;S->adapt=k>0&&k%10==0&&k<=most*3/4;
  each(S,outer,S->nh,S->nn>=3000?2:1<<30);left=0;for(int h=0;h<S->nh;h++)left=larger(left,S->hres[h]);
  if(k>0&&(left<tol||k>=most))break;
  if(S->adapt)each(S,weigh,S->na,512);
  for(int j=0;j<sweeps;j++)perColour(S,sweep);
 }
 S->info[I_OUTERS]+=k;S->info[I_LEFT]=left;if(left>=tol)S->info[I_UNSETTLED]++;
}

// ---------------------------------------------------------------- one time step
static void changed(Sim*S,int from,int to,int wk){
 (void)wk;for(int h=from;h<to;h++){double m=0;for(int j=S->start[h];j<S->start[h+1];j++){v4 d=get4(S->q+4*j)-get4(S->react+4*j);m=larger(m,dot(d,d));*(v4*)(S->react+4*j)=get4(S->q+4*j);}S->hres[h]=root(m)*S->dt;}
}
/* Moves every hair to its new place and measures how strongly any edge turned or stretched. */
static void arrive(Sim*S,int from,int to,int wk){
 (void)wk;
 for(int h=from;h<to;h++){
  moveHair(S,h);double worst=0;
  for(int i=S->start[h];i<S->start[h+1]-1;i++){
   v4 d=get3(S->t+3*i)-get3(S->t0+3*i);double a=size(d)/.35,b=absolute(S->did[i]);if(!(a<=worst))worst=a;if(!(b<=worst))worst=b;
  }
  S->hres[h]=worst;
 }
}
/* Way of two near edges against each other in this step, over the way that is allowed. Below 1 the
   distance at the start is larger than that way, so the two cannot have passed through each other. */
static void passing(Sim*S,int from,int to,int wk){
 (void)wk;double limit=S->P[MOVE_LIMIT];
 for(int k=from;k<to;k++){
  Contact*C=S->con+k;int a=S->pa[k],b=S->pb[k];double rel=0;v4 a0=get3(S->x+3*a)-get3(S->x0+3*a),a1=a0;C->gap=C->bias=0;
  if(b>=0){
   a1=get3(S->x+3*a+3)-get3(S->x0+3*a+3);v4 b0=get3(S->x+3*b)-get3(S->x0+3*b),b1=get3(S->x+3*b+3)-get3(S->x0+3*b+3),d=a0-b0;
   rel=dot(d,d);d=a0-b1;rel=larger(rel,dot(d,d));d=a1-b0;rel=larger(rel,dot(d,d));d=a1-b1;rel=root(larger(rel,dot(d,d)));
   if(C->start-rel<C->wide)C->bias=rel/(limit*C->thin);
   double all=rel/(.9*C->start);if(!(all<=C->bias))C->bias=all;
  }else{
   int j=-1-b;v4 p=get3(S->x0+3*a),d=a0-(follow(S,j,p,S->dt,0)-p);rel=dot(d,d);
   if(S->tool[TOOLS*j]!=PLANE){p=get3(S->x0+3*a+3);d=get3(S->x+3*a+3)-get3(S->x0+3*a+3)-(follow(S,j,p,S->dt,0)-p);rel=larger(rel,dot(d,d));}
   rel=root(rel);if(C->start-rel<0)C->bias=rel/(limit*C->wide);if(!(rel<1e30))C->bias=1e30;
  }
 }
}
/* Forces that remain, and the books of work and heat, after a step that counts. */
static void settle(Sim*S){
 double dt=S->dt,*E=S->energy,*P=S->P;const double*q=S->q;
 for(int k=0;k<S->nt;k++)for(int c=0;c<6;c++)S->tool[TOOLS*k+T_FORCE+c]=0;
 double rub=0,work=0;
 for(int i=0;i<4*S->nn;i++)S->h[i]=0;
 if(S->na)perColour(S,spread);
 for(int k=0;k<S->np;k++){
  Contact*C=S->con+k;v4 f={0};
  if(C->on){
   f=C->r*(1/dt);const double*a=q+4*C->a;v4 u=get4(a)*(1-C->sa)+get4(a+4)*C->sa+C->ca*a[3];
   if(C->b>=0){const double*b=q+4*C->b;u+=C->cb*b[3]-get4(b)*(1-C->sb)-get4(b+4)*C->sb;}
   else{
    u-=C->vt;work+=dot(C->r,C->vt+C->n*C->stick);double*T=S->tool+TOOLS*(-1-C->b);
    v4 z=get3(S->x+3*C->a)*(1-C->sa)+get3(S->x+3*C->a+3)*C->sa-C->n*(.5*C->wide)-get3(T+T_CENTRE)-get3(T+T_SHIFT);
    put3(T+T_FORCE,get3(T+T_FORCE)-f);put3(T+T_TORQUE,get3(T+T_TORQUE)-cross(z,f));
   }
   rub-=dot(C->r-C->n*dot(C->r,C->n),u);
  }
  put3(S->pr+3*k,f);S->ps[k]=C->on?C->sticky:0;
 }
 double drag=0,load=0;
 for(int h=0;h<S->nh;h++){
  int s=S->start[h],e=S->start[h+1],held=0;
  for(int j=s;j<e;j++){
   const unsigned char*x=S->fix+4*j;held|=x[0]|(j<e-1&&x[3]);v4 v=get3(q+4*j);
   drag+=dt*(P[DRAG]*(S->mass[j]*dot(v,v)+(j<e-1?S->spinMass[j]*q[4*j+3]*q[4*j+3]:0))+S->brake[j]*dot(v,v));load+=dt*dot(get3(S->load+3*j),v);
   for(int c=0;c<4;c++)S->react[4*j+c]=0;
   put3(S->v+3*j,v);S->spin[j]=q[4*j+3];S->pull[j]=j<e-1?S->bs[4*j+3]*(S->len[j]-S->rest[j]):0;
  }
  if(!held)continue;
  double*y=S->scratch[0];product(S,h,q+4*s,y);
  for(int j=s;j<e;j++)for(int c=0;c<4;c++)if(S->fix[4*j+c]&&!(c==3&&j==e-1)){double R=(y[4*(j-s)+c]-S->f[4*j+c]-S->h[4*j+c])/dt;S->react[4*j+c]=R;work+=R*dt*S->vh[4*j+c];}
 }
 E[E_WORK]+=work;E[E_RUB]+=rub;E[E_DRAG]+=drag;E[E_LOAD]+=load;
 for(int k=0;k<S->nt;k++){double*T=S->tool+TOOLS*k;put3(T+T_P0,get3(T+T_NEW0));put3(T+T_P1,get3(T+T_NEW1));put3(T+T_CENTRE,get3(T+T_CENTRE)+get3(T+T_SHIFT));}
}
/* A place where two hairs come free runs further in one step than two near hairs may, however short the step is, as
   long as its own spring is stronger than its drag. Instead of a shorter step for the whole scene, such a place gets a
   drag of its own (`brake`), so large that it goes about .65 of the allowed way, and loses it when it is through.
   At rest a brake does nothing. near: largest way of a pair over the allowed one; returns 1 when the step has to be done again. */
static int restrain(Sim*S,double*near,int failed){
 double dt=S->dt,goal=.65;int braked=0,again=0;double*want=S->went;
 for(int i=0;i<S->nn;i++)want[i]=0;
 for(int k=0;k<S->np;k++){
  const Contact*C=S->con+k;double w=C->bias;if(!(w>.3))continue;
  int e[4]={S->pa[k],S->pa[k]+1,S->pb[k]>=0?S->pb[k]:-1,S->pb[k]>=0?S->pb[k]+1:-1};double way[4]={0},most=0;
  for(int j=0;j<4;j++)if(e[j]>=0){way[j]=size(get3(S->x+3*e[j])-get3(S->x0+3*e[j]));most=larger(most,way[j]);}
  for(int j=0;j<4;j++)if(e[j]>=0&&way[j]>.35*most)want[e[j]]=larger(want[e[j]],w);
 }
 for(int h=0;h<S->nh;h++){
  int s=S->start[h],e=S->start[h+1],any=0;for(int i=s;i<e;i++)any|=S->brake[i]>0||want[i]>goal;
  if(!any)continue;
  if(!S->touched[h]&&!S->hprim[h]){give(S,h);S->hprim[h]=1;}
  for(int i=s;i<e;i++)if(!S->fix[4*i]&&(S->brake[i]>0||want[i]>goal)){
   const M4*z=S->Z+i;double own=3/(z->c[0][0]+z->c[1][1]+z->c[2][2]),had=dt*S->brake[i],now=had,w=want[i]/goal;
   if(w>1){now+=own*(smaller(w,8)*(failed?1.2:1)-1);if(want[i]>1)again=1;}
   else if(!failed)now=larger(0,now+own*(larger(w,.7)-1));
   S->brake[i]=now/dt;if(now>0)braked++;
  }
 }
 S->info[I_BRAKED]=braked;
 // With many places on the brake the whole scene is moving, and then the step has to be shorter.
 // A pair that went too far and that no brake can hold (held nodes, tools) keeps its way: then the step is too long.
 if(again||*near<=1){double share=(double)braked/S->nn/.06;*near=again?smaller(share,1):share;}
 return again;
}
/* One step of dt seconds. Returns 1 when it counts, 0 when it was thrown away (then the scene is as before). */
int OUT(ss_step)(Sim*S,double dt){
 double*I=S->info,*P=S->P;S->dt=dt;S->geo=1;S->newton=0;S->shrink=.5;int touching=P[CONTACTS]>0&&(S->nh>1||S->nt>0||P[SELF_SKIP]>=0);
 poses(S,dt);each(S,begin,S->nh,8);
 if(touching){if(!S->built||S->failed||strayed(S,1)>.8)neighbours(S);}else{S->np=0;S->na=0;}
 int most=(int)P[NEWTONS];
 for(int it=0;it<most;it++){
  S->newton=it;each(S,setUp,S->nh,4);
  S->na=0;__builtin_memset(S->mark,0,S->nn);
  if(S->np){
   each(S,meet,S->np,128);sortContacts(S);
   for(int k=0;k<S->na;k++){Contact*C=S->con+S->act[k];S->mark[C->a]=S->mark[C->a+1]=1;if(C->b>=0)S->mark[C->b]=S->mark[C->b+1]=1;}
  }
  each(S,prepare,S->nh,4);for(int h=0;h<S->nh;h++)I[I_SOFTER]+=S->hres[h];
  I[I_NEWTONS]++;if(S->na)contactLoop(S);
  each(S,changed,S->nh,16);double d=0;for(int h=0;h<S->nh;h++)d=larger(d,S->hres[h]);
  if(it>0&&d<P[NEWTON_TOL])break;
 }
 each(S,arrive,S->nh,8);
 double worst=0;for(int h=0;h<S->nh;h++)if(!(S->hres[h]<=worst))worst=S->hres[h];
 double gap=1e30,low=1e30,near=0;int again=0;S->failed=0;
 if(S->np){
  each(S,passing,S->np,256);for(int k=0;k<S->np;k++)if(!(S->con[k].bias<=near))near=S->con[k].bias;
  if(P[BRAKE]>0&&S->tries<8&&near<1e6)again=restrain(S,&near,near>1||!(worst<=1));
  if(!(near<=worst))worst=near;
  double s=strayed(S,0);
  if(!(s<=1)){ // Something ran out of the list: no answer. When it ran less far than the list can look, one longer list is enough.
   double way=0;for(int i=0;i<S->nn;i++){double w=size(get3(S->x+3*i)-get3(S->x0+3*i));S->went[i]=w;if(!(w<=way))way=w;}
   if(3*way<=5*P[SKIN]&&S->tries<8){S->failed=1;again=1;}else if(!(s<=worst))worst=s;
  }
  for(int k=0;k<S->npTool;k++){const Contact*C=S->con+k;if(C->clear>=gap&&C->clear>0)continue;gap=smaller(gap,C->clear);low=smaller(low,C->start/(C->start-C->clear));}
 }
 I[I_MOVE]=worst;I[I_CONTACTS]=S->na;I[I_COLOURS]=S->nc;
 if(again||!(worst<=1)){
  if(again&&worst<=1){S->shrink=1;S->tries++;I[I_AGAIN]++;}else{S->shrink=worst<1e6?smaller(.7,larger(.05,.85/worst)):.05;S->tries=0;}
  for(int i=0;i<3*S->nn;i++){S->x[i]=S->x0[i];S->v[i]=S->v0[i];S->m1[i]=S->m10[i];S->t[i]=S->t0[i];}
  for(int i=0;i<S->nn;i++){S->spin[i]=S->spin0[i];S->tau[i]=S->tau0[i];}
  for(int h=0;h<S->nh;h++)lay(S,h);
  I[I_REJECTED]++;return 0;
 }
 settle(S);S->tries=0;
 I[I_TIME]+=dt;I[I_STEP]=dt;I[I_STEPS]++;I[I_GAP]=gap;if(low<I[I_CLOSEST])I[I_CLOSEST]=low;
 return 1;
}
/* Runs for some seconds with steps of at most dt; shorter ones where something moves too far. Returns the seconds done. */
double OUT(ss_advance)(Sim*S,double seconds,double dt){
 double left=seconds;
 while(left>1e-9*seconds){
  double d=smaller(smaller(dt,S->dtSoft),left);if(left-d<1e-9*seconds)d=left;
  // The next step is as long as the way of this one allows. A last piece that was cut short says nothing about it.
  if(ss_step(S,d)){double had=smaller(dt,S->dtSoft),w=S->info[I_MOVE],next=d*(w>.65?.85/w:1.3);left-=d;S->dtSoft=smaller(dt,d<had?larger(next,had):next);}
  else{S->dtSoft=d*S->shrink;if(S->dtSoft<dt*1e-7)break;}
 }
 return seconds-left;
}

// ---------------------------------------------------------------- measures
/* Fills energy[]: motion, stretch, bending, twist, height, guides (N mm). The sums of work and heat are kept by the steps. */
void OUT(ss_measure)(Sim*S){
 double*E=S->energy,*P=S->P;for(int k=0;k<=E_GUIDE;k++)E[k]=0;v4 mv={0},mr={0},mx={0};double all=0;
 for(int h=0;h<S->nh;h++){
  int s=S->start[h],e=S->start[h+1];
  for(int i=s;i<e;i++){
   v4 v=get3(S->v+3*i),x=get3(S->x+3*i);double m=S->mass[i];E[E_KINETIC]+=.5*P[INERTIA]*m*dot(v,v);
   E[E_HEIGHT]-=m*(P[0]*x[0]+P[1]*x[1]+P[2]*x[2]);mv+=v*m;mr+=cross(x,v)*m;mx+=x*m;all+=m;
   if(i==e-1)continue;
   double w=S->spin[i];E[E_KINETIC]+=.5*P[INERTIA]*S->spinMass[i]*w*w;mr+=get3(S->t+3*i)*(S->spinMass[i]*w);
   v4 d=get3(S->x+3*i+3)-x;double l=size(d),z=l-S->rest[i];E[E_STRETCH]+=.5*S->bs[4*i+3]*z*z;
   if(S->guide[i]>0){v4 g=d-get3(S->aim+3*i);E[E_GUIDE]+=.5*S->guide[i]*dot(g,g);}
   if(i==s)continue;
   v4 a=get3(S->t+3*i-3),b=get3(S->t+3*i),kb=cross(a,b)*(2/(1+dot(a,b)));
   double k1=.5*dot(kb,get3(S->m2+3*i-3)+get3(S->m2+3*i))-S->kd[3*i],k2=-.5*dot(kb,get3(S->m1+3*i-3)+get3(S->m1+3*i))-S->kd[3*i+1],k3=S->tau[i]-S->kd[3*i+2];
   E[E_BEND]+=.5*(S->bs[4*i]*k1*k1+S->bs[4*i+1]*k2*k2);E[E_TWIST]+=.5*S->bs[4*i+2]*k3*k3;
  }
 }
 put3(S->info+20,mv);put3(S->info+23,mr);put3(S->info+26,mx*(1/all));S->info[29]=all;
}
/* Gauss integral of two straight pieces: exact solid angle over 4 pi (Klenin and Langowski 2000). */
static double turnsOf(v4 a0,v4 a1,v4 b0,v4 b1){
 v4 r13=b0-a0,r14=b1-a0,r23=b0-a1,r24=b1-a1,n[4]={cross(r13,r14),cross(r14,r24),cross(r24,r23),cross(r23,r13)};double sum=0;
 for(int k=0;k<4;k++){double l=size(n[k]);if(l<1e-30)return 0;n[k]=n[k]*(1/l);}
 for(int k=0;k<4;k++){double c=dot(n[k],n[(k+1)&3]);c=c>1?1:c<-1?-1:c;sum+=atan2Of(c,root(1-c*c));}
 double side=dot(cross(b1-b0,a1-a0),r13);return side==0?0:side>0?sum/(4*PI):-sum/(4*PI);
}
/* How often two stretches of hair wind round each other: nodes i0..i1 against nodes j0..j1 (turns, signed). */
static double windingOf(Sim*S,int i0,int i1,int j0,int j1,v4 far){
 double sum=0;for(int i=i0;i<i1;i++)for(int j=j0;j<j1;j++)sum+=turnsOf(get3(S->x+3*i),get3(S->x+3*i+3),get3(S->x+3*j)+far,get3(S->x+3*j+3)+far);return sum;
}
double OUT(ss_winding)(Sim*S,int i0,int i1,int j0,int j1,double x,double y){v4 far={x,y,0,0};return windingOf(S,i0,i1,j0,j1,far);}
static double alongHair(Sim*S,int e,double s){double l=0;for(int i=S->start[S->hairOf[e]];i<e;i++)l+=S->rest[i];return l+s*S->rest[e];}
static int nodeAt(Sim*S,int h,double place,int up){int i=S->start[h],e=S->start[h+1]-1;double l=0;while(i<e&&l+S->rest[i]*(up?1e-9:1-1e-9)<place){l+=S->rest[i];i++;}return i;}
/* Lists every place where two hairs touch, with the winding of the stretch around it.
   reach: hair on both sides that is looked at (mm). Returns the number; 10 numbers each in links[]. */
int OUT(ss_links)(Sim*S,double reach){
 int n=0,*o=take(sizeof(int)*(S->np+1));
 for(int k=0;k<S->npTool&&k<S->np;k++){const double*f=S->pr+3*k;if(f[0]*f[0]+f[1]*f[1]+f[2]*f[2]>0)o[n++]=k;}
 // By hair pair, then along the first hair.
#define KEY(k) (((uint64_t)S->hairOf[S->pa[k]]*(uint64_t)S->nh+(uint64_t)S->hairOf[S->pb[k]]))
#define BEFORE(p,q) (KEY(p)<KEY(q)||(KEY(p)==KEY(q)&&p<q))
 for(int g=n/2;g>0;g/=2)for(int i=g;i<n;i++){int v=o[i],j=i;while(j>=g&&BEFORE(v,o[j-g])){o[j]=o[j-g];j-=g;}o[j]=v;}
 if(n>S->capL){drop(S->links);S->capL=n+n/4+16;S->links=take(sizeof(double)*10*S->capL);}
 int m=0;
 for(int i=0;i<n;){
  int k=o[i],ha=S->hairOf[S->pa[k]],hb=S->hairOf[S->pb[k]];double a=alongHair(S,S->pa[k],S->con[k].sa),b=alongHair(S,S->pb[k],S->con[k].sb),a0=a,a1=a,b0=b,b1=b,f=0,g=1e30;int c=0;v4 far=copyOf(S,S->pa[k],S->pb[k]);
  for(;;){
   f+=size(get3(S->pr+3*k));g=smaller(g,S->con[k].clear);c++;i++;if(i>=n)break;
   k=o[i];if(S->hairOf[S->pa[k]]!=ha||S->hairOf[S->pb[k]]!=hb)break;
   v4 now=copyOf(S,S->pa[k],S->pb[k])-far;if(dot(now,now)>0)break; // another copy of the same hair
   a=alongHair(S,S->pa[k],S->con[k].sa);b=alongHair(S,S->pb[k],S->con[k].sb);if(a>a1+reach||b>b1+reach||b<b0-reach)break;
   a1=larger(a1,a);b0=smaller(b0,b);b1=larger(b1,b);
  }
  int i0=nodeAt(S,ha,a0-reach,0),i1=nodeAt(S,ha,a1+reach,1),j0=nodeAt(S,hb,b0-reach,0),j1=nodeAt(S,hb,b1+reach,1);if(ha==hb&&j0<i1){int c0=(i1+j0)/2;i1=c0;j0=c0+1;}
  double*L=S->links+10*m++;L[0]=ha;L[1]=hb;L[2]=a0;L[3]=a1;L[4]=b0;L[5]=b1;L[6]=windingOf(S,i0,i1,j0,j1,far);L[7]=c;L[8]=f;L[9]=g;
 }
 drop(o);S->nl=m;return m;
}
/* Largest number of contacts that ss_contacts can write. */
int OUT(ss_contacts)(Sim*S,double*out,int room){
 int n=0;for(int k=0;k<S->np;k++){const double*f=S->pr+3*k;if(f[0]*f[0]+f[1]*f[1]+f[2]*f[2]<=0)continue;if(out&&n<room){Contact*C=S->con+k;double*o=out+10*n;o[0]=C->a;o[1]=C->b;o[2]=C->sa;o[3]=C->sb;put3(o+4,C->n);double N=dot(get3(f),C->n);o[7]=N;o[8]=size(get3(f)-C->n*N);o[9]=S->ps[k];}n++;}
 return n;
}

// ---------------------------------------------------------------- saving
static size_t item(unsigned char**at,void*p,size_t bytes,int mode){
 size_t full=(bytes+7)&~(size_t)7;if(mode==1){__builtin_memcpy(*at,p,bytes);__builtin_memset(*at+bytes,0,full-bytes);}else if(mode==2)__builtin_memcpy(p,*at,bytes);if(mode)*at+=full;return full;
}
static size_t walk(Sim*S,unsigned char*at,int mode){
 size_t n=0,N=(size_t)S->nn,D=sizeof(double);
#define ITEM(p,b) n+=item(&at,p,b,mode)
 ITEM(S->P,D*NUMBERS);ITEM(S->info,D*NUMBERS);ITEM(S->energy,D*NUMBERS);double few[4]={S->dtSoft,S->skinNow,S->built,S->npTool};ITEM(few,D*4);S->dtSoft=few[0];S->skinNow=few[1];S->built=(int)few[2];S->npTool=(int)few[3];
 ITEM(S->x,D*3*N);ITEM(S->v,D*3*N);ITEM(S->spin,D*N);ITEM(S->m1,D*3*N);ITEM(S->tau,D*N);ITEM(S->rest,D*N);ITEM(S->ha,D*N);ITEM(S->hb,D*N);ITEM(S->kap,D*3*N);ITEM(S->kd,D*3*N);
 ITEM(S->mat,D*MATS*(size_t)S->nh);ITEM(S->rho,D*(size_t)S->nh);ITEM(S->hold,4*N);ITEM(S->holdSpin,4*N);ITEM(S->load,D*3*N);ITEM(S->guide,D*N);ITEM(S->aim,D*3*N);
 ITEM(S->tool,D*TOOLS*(size_t)S->nt);ITEM(S->tl,D*6*(size_t)S->nt);ITEM(S->xl,D*3*N);ITEM(S->pull,D*N);ITEM(S->react,D*4*N);
 if(S->form>1){double more[2]={S->reach,S->toolLook};ITEM(more,D*2);S->reach=more[0];S->toolLook=more[1];ITEM(S->look,D*N);ITEM(S->room,D*N);ITEM(S->brake,D*N);}else if(mode==2)S->built=0;
 if(S->np){ITEM(S->pa,4*(size_t)S->np);ITEM(S->pb,4*(size_t)S->np);ITEM(S->ps,4*(size_t)S->np);ITEM(S->pr,D*3*(size_t)S->np);}
 return n;
}
/* Room for the caller, and giving it back. */
void*OUT(ss_room)(int bytes){return take((size_t)bytes);}
void OUT(ss_drop)(void*p){drop(p);}
/* Writes the whole scene to `out` (or only counts when out is 0). Returns the bytes. Layout: README "File". */
int OUT(ss_pack)(Sim*S,unsigned char*out){
 S->form=2;int head[8]={0x31525453,2,S->nh,S->nn,S->nt,S->np,0,0};size_t n=0;unsigned char*at=out;int mode=out?1:0;
 n+=item(&at,head,sizeof(head),mode);n+=item(&at,S->start,4*(size_t)(S->nh+1),mode);return (int)(n+walk(S,at,mode));
}
Sim*OUT(ss_unpack)(unsigned char*in,int threads){
 int head[8];unsigned char*at=in;item(&at,head,sizeof(head),2);if(head[0]!=0x31525453||head[1]<1||head[1]>2||head[2]<0)return 0;
 int*start=(int*)at,*counts=take(sizeof(int)*(head[2]+1));for(int h=0;h<head[2];h++)counts[h]=start[h+1]-start[h];at+=(4*(size_t)(head[2]+1)+7)&~(size_t)7;
 Sim*S=ss_create(head[2],counts,head[4],threads);drop(counts);if(!S)return 0;S->np=head[5];S->form=head[1];
 int cap=S->np+64;S->capP=cap;S->pa=take(4*cap);S->pb=take(4*cap);S->ps=take(4*cap);S->pr=take(sizeof(double)*3*cap);S->con=take(sizeof(Contact)*cap);S->act=take(4*cap);S->ord=take(4*cap);S->colourOf=take(4*cap);S->colourStart=take(4*70);
 walk(S,at,2);for(int h=0;h<S->nh;h++)layOut(S,h,0);double*keep=take(sizeof(double)*3*(S->nn+1));__builtin_memcpy(keep,S->kd,sizeof(double)*3*S->nn);ss_material(S);__builtin_memcpy(S->kd,keep,sizeof(double)*3*S->nn);drop(keep);
 S->dt=1;S->newton=0;each(S,meet,S->np,128); // so that contacts and links can be read before the first step
 return S;
}

// ---------------------------------------------------------------- self test of the formulas
/* Compares force and stiffness of one hair with differences of the energy and of the force.
   out: worst relative error of the force, of the stiffness. The hair is left as it was. */
void OUT(ss_check)(Sim*S,int h,double step,double*out){
 int s=S->start[h],n=S->start[h+1]-s;double*g=take(sizeof(double)*4*(n+1)),*g0=take(sizeof(double)*4*(n+1)),*u=take(sizeof(double)*4*(n+1)),*y=take(sizeof(double)*4*(n+1)),*gg=take(sizeof(double)*4*(n+1)),*full=take(sizeof(double)*16*n*n);
 S->dt=1;double top=0,bad=0,topK=0,badK=0;
 for(int i=s;i<s+n;i++){for(int c=0;c<3;c++){S->x0[3*i+c]=S->x[3*i+c];S->m10[3*i+c]=S->m1[3*i+c];}S->tau0[i]=S->tau[i];}
 lay(S,h);stiffness(S,h,1,g0);for(int k=0;k<4*n;k++)top=larger(top,absolute(g0[k]));
 M4*K0=take(sizeof(M4)*(n+1)),*K1=take(sizeof(M4)*(n+1)),*K2=take(sizeof(M4)*(n+1));__builtin_memcpy(K0,S->A0+s,sizeof(M4)*n);__builtin_memcpy(K1,S->A1+s,sizeof(M4)*n);__builtin_memcpy(K2,S->A2+s,sizeof(M4)*n);
 for(int k=0;k<4*n-1;k++){
  double E[2],size1=k%4==3?step*20:step;
  for(int side=0;side<2;side++){
   for(int j=0;j<4*n;j++)S->q[4*s+j]=0;S->q[4*s+k]=side?-size1:size1;for(int i=s;i<s+n;i++)S->did[i]=0;
   moveHair(S,h);ss_measure(S);E[side]=S->energy[E_STRETCH]+S->energy[E_BEND]+S->energy[E_TWIST]+S->energy[E_GUIDE];stiffness(S,h,1,side?gg:g);
   for(int i=s;i<s+n;i++){for(int c=0;c<3;c++){S->x[3*i+c]=S->x0[3*i+c];S->m1[3*i+c]=S->m10[3*i+c];}S->tau[i]=S->tau0[i];}
   lay(S,h);
  }
  bad=larger(bad,absolute((E[0]-E[1])/(2*size1)-g0[k])*(k%4==3?20:1));
  __builtin_memcpy(S->A0+s,K0,sizeof(M4)*n);__builtin_memcpy(S->A1+s,K1,sizeof(M4)*n);__builtin_memcpy(S->A2+s,K2,sizeof(M4)*n);
  for(int j=0;j<4*n;j++)u[j]=j==k;product(S,h,u,y);
  // The derivative of the force is not quite symmetric where the hair is not at rest about its own axis
  // (moving the second axis along two ways in turn is not the same in both orders). Its even part is compared.
  for(int j=0;j<4*n;j++){double c=(j%4==3?20:1)*(k%4==3?20:1);topK=larger(topK,absolute(y[j])*c);full[j+4*n*k]=((g[j]-gg[j])/(2*size1)-y[j])*c;}
 }
 for(int k=0;k<4*n-1;k++)for(int j=0;j<=k;j++)badK=larger(badK,absolute(.5*(full[j+4*n*k]+full[k+4*n*j])));
 out[0]=bad/top;out[1]=badK/topK;drop(g);drop(g0);drop(u);drop(y);drop(gg);drop(full);drop(K0);drop(K1);drop(K2);
}
