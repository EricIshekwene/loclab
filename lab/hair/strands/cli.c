// Command line program for long runs: reads a saved scene, runs it, writes it back.
//
//   strands run in.strands out.strands --seconds 1 --step 1e-3 [--threads 4] [--every .1 [--frames file] [--log file --watch 0,81]]
//   strands steps in.strands out.strands --count 100 --step 1e-3 [--threads 4]
//
// The file is the one of `save()` in solver.js (README.md, "File"). `run` shortens a step where
// something moves too far; `steps` tries exactly `count` steps of the given length. The last line
// on the standard output is one line of JSON with counters, energies and the time it took.
// Frames: for every frame one 64-bit number (time, s) and then x y z of all nodes as 32-bit numbers.
// Log: one line per `every`: time [s], touching places, force of the holder on each watched node x y z [N].
#include "strands.c"
#include <stdio.h>
#include <time.h>

static double clockNow(void){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+1e-9*t.tv_nsec;}
static int fail(const char*text){fprintf(stderr,"strands: %s\n",text);return 1;}
static void frame(Sim*S,FILE*f){
 fwrite(&S->info[I_TIME],8,1,f);for(int i=0;i<3*S->nn;i++){float v=(float)S->x[i];fwrite(&v,4,1,f);}
}
static void note(Sim*S,FILE*f,const char*watch){
 fprintf(f,"%.9g %.0f",S->info[I_TIME],S->info[I_CONTACTS]);
 for(const char*p=watch;p&&*p;){int k=(int)strtol(p,(char**)&p,10);if(*p==',')p++;if(k>=0&&k<S->nn)fprintf(f," %.6g %.6g %.6g",S->react[4*k],S->react[4*k+1],S->react[4*k+2]);}
 fputc('\n',f);
}
int main(int argc,char**argv){
 if(argc<4||(strcmp(argv[1],"run")&&strcmp(argv[1],"steps")))return fail("use: strands run|steps in out --seconds s|--count n --step s [--threads n] [--every s --frames file --log file --watch nodes]");
 double seconds=0,step=1e-3,every=0;int threads=1,count=0;const char*frames=0,*log=0,*watch=0;
 for(int k=4;k+1<argc;k+=2){
  const char*o=argv[k],*v=argv[k+1];
  if(!strcmp(o,"--seconds"))seconds=atof(v);else if(!strcmp(o,"--step"))step=atof(v);else if(!strcmp(o,"--threads"))threads=atoi(v);
  else if(!strcmp(o,"--count"))count=atoi(v);else if(!strcmp(o,"--every"))every=atof(v);else if(!strcmp(o,"--frames"))frames=v;
  else if(!strcmp(o,"--log"))log=v;else if(!strcmp(o,"--watch"))watch=v;else return fail("unknown option");
 }
 if(!(step>0))return fail("--step must be above 0");
 FILE*f=fopen(argv[2],"rb");if(!f)return fail("cannot open the scene");
 fseek(f,0,SEEK_END);long size=ftell(f);rewind(f);unsigned char*bytes=malloc((size_t)size+64);
 if(size<32||fread(bytes,1,(size_t)size,f)!=(size_t)size)return fail("cannot read the scene");
 fclose(f);Sim*S=ss_unpack(bytes,threads);free(bytes);if(!S)return fail("this is no saved strand scene");
 FILE*out=frames?fopen(frames,"wb"):0,*book=log?fopen(log,"w"):0;if((frames&&!out)||(log&&!book))return fail("cannot write the frames or the log");double t0=clockNow(),done=0;double before=S->info[I_STEPS];int ok=1;
 if(!strcmp(argv[1],"run")){
  while(ok&&done<seconds*(1-1e-9)){double part=every>0&&every<seconds-done?every:seconds-done,got=ss_advance(S,part,step);done+=got;ok=got>=part*(1-1e-6);if(out)frame(S,out);if(book)note(S,book,watch);}
 }else for(int k=0;k<count;k++){ss_step(S,step);if(out)frame(S,out);}
 double wall=clockNow()-t0;if(out)fclose(out);if(book)fclose(book);
 const double*I=S->info,*E=S->energy;int n=ss_pack(S,0);bytes=malloc((size_t)n+64);ss_pack(S,bytes);f=fopen(argv[3],"wb");if(!f||fwrite(bytes,1,(size_t)n,f)!=(size_t)n)return fail("cannot write the result");
 fclose(f);free(bytes);ss_measure(S);
 printf("{\"finished\":%s,\"seconds\":%.17g,\"wall\":%.6g,\"threads\":%d,\"hairs\":%d,\"nodes\":%d,\"steps\":%.0f,\"rejected\":%.0f,\"newtonSteps\":%.0f,\"rounds\":%.0f,\"contacts\":%.0f,\"pairs\":%.0f,\"unsettled\":%.0f,\"closest\":%.6g,\"stepsPerSecond\":%.6g,\"motion\":%.6g,\"stretch\":%.6g,\"bend\":%.6g,\"twist\":%.6g,\"work\":%.6g,\"rub\":%.6g}\n",
  ok?"true":"false",I[I_TIME],wall,S->threads,S->nh,S->nn,I[I_STEPS],I[I_REJECTED],I[I_NEWTONS],I[I_OUTERS],I[I_CONTACTS],I[I_PAIRS],I[I_UNSETTLED],I[I_CLOSEST],(I[I_STEPS]-before)/wall,E[E_KINETIC],E[E_STRETCH],E[E_BEND],E[E_TWIST],E[E_WORK],E[E_RUB]);
 ss_free(S);return ok?0:2;
}
