/* LocLab interactive millimetre solver.
 * Axes match the Blender fixture. The radial shell is sampled from mint.glb
 * (Mint African Man Head, CC0). The shell stores first-hit depths from [0,8,53]
 * in quarter mm, 80 azimuth columns, 41 polar rows, angular step PI/40.
 * See DYNAMICS.md for units and solver limits. The simulated material is
 * synthetic. Collision tests are discrete, and forces are uncalibrated.
 */
;(function(global) {
  "use strict";
  const shell = new Uint16Array([374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,373,373,373,373,373,373,373,374,374,374,374,374,374,374,374,375,375,375,375,375,375,375,375,375,375,375,375,375,375,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,374,375,375,375,375,375,376,376,376,376,376,376,376,376,376,376,376,376,375,375,375,375,375,375,375,374,374,374,374,374,374,373,373,373,374,374,374,374,374,374,374,374,374,374,374,375,375,375,375,376,376,376,376,376,376,376,376,376,376,376,375,375,375,375,375,375,375,375,375,375,375,374,374,374,374,374,374,374,374,374,374,375,375,375,376,376,376,376,376,377,377,377,377,377,377,377,377,377,376,376,376,376,376,375,375,375,374,374,374,374,374,374,373,374,374,374,374,374,374,375,375,375,376,376,376,376,377,377,377,377,377,377,377,377,378,378,378,377,377,377,377,377,377,377,377,376,376,376,375,375,375,374,374,374,374,374,374,374,374,374,374,375,375,376,376,377,377,377,378,378,378,379,379,379,379,379,379,378,378,378,377,377,377,377,376,376,375,375,375,375,374,374,374,374,374,374,375,375,376,376,376,376,376,376,377,377,378,378,379,379,379,379,379,379,379,379,379,379,379,379,379,378,378,377,377,376,376,375,375,375,375,375,375,374,374,374,374,374,375,374,375,375,375,376,377,377,378,379,379,380,381,381,382,382,382,382,381,381,380,379,379,378,378,377,376,376,375,375,375,374,374,374,374,374,373,373,373,374,374,374,375,376,376,378,378,379,379,380,380,380,381,381,381,381,381,381,381,381,381,380,380,380,379,378,378,377,376,376,375,375,374,374,373,373,373,373,373,373,373,373,373,374,375,376,377,378,379,380,381,382,383,384,385,385,385,385,384,383,382,381,380,380,379,378,377,376,375,374,374,373,373,372,373,373,371,372,372,373,374,375,375,376,377,377,379,379,380,381,382,382,382,383,383,383,383,383,383,383,382,382,382,381,381,380,379,378,377,376,375,375,374,373,373,372,372,371,371,371,371,371,372,373,374,376,377,379,381,382,383,384,386,387,388,388,389,388,387,386,385,384,383,382,380,379,377,376,375,374,372,372,371,371,370,371,369,369,370,371,372,373,375,376,378,379,380,381,381,382,383,384,384,385,385,384,385,385,385,384,384,384,383,383,382,380,380,379,378,376,375,374,372,372,371,370,369,369,368,369,369,369,370,371,372,375,377,379,381,383,384,386,388,389,391,392,392,392,390,389,388,386,384,383,381,379,377,375,373,371,371,369,369,368,368,368,366,368,369,370,371,372,374,376,377,379,380,382,383,384,384,385,386,386,386,387,387,387,387,386,386,385,385,384,383,381,381,379,378,376,374,373,371,370,369,368,367,366,366,366,366,366,367,368,370,372,374,377,379,382,384,387,389,392,394,396,397,396,394,391,389,387,385,382,379,376,374,372,370,369,367,367,366,366,365,366,364,365,366,368,369,371,373,375,377,379,380,382,383,384,385,386,387,387,387,388,388,388,388,387,387,386,385,384,383,382,380,379,377,375,373,371,369,367,366,364,364,363,362,362,364,363,364,364,366,370,372,374,376,380,385,387,390,393,395,397,399,398,396,393,390,387,384,380,376,374,372,370,366,364,364,364,364,362,361,363,359,360,362,364,366,369,371,373,376,378,380,382,384,385,386,387,387,388,388,388,389,388,388,388,387,387,386,385,383,382,380,378,376,374,371,369,367,364,361,360,359,357,356,355,357,360,360,360,361,363,368,373,375,377,383,388,389,392,395,396,397,398,395,392,389,386,382,378,375,373,368,363,361,360,359,359,358,355,356,358,353,355,357,359,362,365,369,372,375,377,380,382,384,385,386,387,387,388,388,388,389,388,389,388,387,387,386,385,383,382,380,377,375,372,369,366,362,360,357,355,353,351,349,349,349,353,355,354,356,357,362,367,371,374,378,382,386,387,391,391,391,392,390,386,386,382,378,374,371,367,362,358,356,354,354,353,349,349,350,352,345,347,350,353,357,361,365,368,372,375,379,381,383,385,386,387,388,388,388,389,389,389,389,388,388,387,386,385,383,381,378,376,372,369,365,362,358,354,351,348,346,344,341,340,341,342,345,347,347,345,343,352,355,361,370,373,374,376,377,382,382,381,376,375,373,371,370,362,355,351,346,342,346,345,345,342,339,340,341,343,337,339,343,347,352,357,362,366,370,374,376,379,382,384,385,386,387,388,388,389,389,389,389,388,388,387,385,384,382,380,377,374,370,366,362,358,352,347,343,340,337,335,334,333,332,332,333,334,336,332,329,335,340,348,356,362,363,364,366,367,367,367,366,365,362,361,355,346,340,335,328,329,334,333,333,332,332,332,333,334,330,334,337,341,345,351,357,362,367,371,374,377,380,383,384,386,387,387,388,389,389,388,388,388,387,386,385,383,381,378,375,371,367,362,357,351,345,341,337,334,330,327,326,326,326,326,326,327,326,322,326,333,339,346,352,357,362,365,367,368,369,369,367,364,362,357,351,346,339,332,325,322,325,327,327,326,325,325,325,327,322,325,329,335,341,347,352,357,363,368,372,376,379,381,384,385,387,387,388,389,389,389,389,388,387,386,384,382,380,376,373,368,362,357,352,347,342,335,329,325,322,320,319,319,319,320,320,320,318,315,322,330,338,345,352,359,364,367,369,370,370,370,368,366,363,358,352,345,338,330,321,315,318,321,321,321,319,319,319,320,315,318,322,327,333,339,346,353,360,365,370,373,377,380,383,384,386,387,388,388,388,388,388,388,387,385,383,380,377,374,369,365,359,353,346,340,333,328,323,319,316,314,312,312,312,313,314,315,312,310,318,327,335,343,351,359,365,369,371,372,371,371,369,367,364,358,351,344,336,327,318,310,312,316,314,313,312,312,312,313,309,312,316,320,326,334,341,348,355,361,367,371,375,379,381,383,385,386,387,388,388,388,388,387,386,384,382,379,375,371,367,361,355,347,340,333,327,321,316,312,309,308,306,306,306,306,308,307,302,308,316,324,334,342,351,358,365,370,372,372,372,371,370,368,364,358,350,343,335,325,316,308,304,309,309,307,306,306,306,307,304,307,311,317,323,331,338,345,352,358,364,369,373,377,380,382,384,386,387,387,388,387,387,386,385,383,380,377,374,370,365,359,352,344,338,331,324,317,312,307,304,302,302,301,301,300,299,297,299,307,316,326,335,344,353,361,369,373,374,374,374,373,373,371,367,361,353,345,336,326,316,307,300,297,299,301,301,301,301,302,299,302,307,313,319,326,334,342,349,356,362,367,372,375,379,381,383,385,386,387,387,387,387,386,384,382,379,376,372,367,362,356,349,342,334,327,319,313,307,302,299,298,297,296,296,295,292,292,298,307,317,328,342,352,360,368,374,380,382,380,380,380,381,380,374,368,360,352,342,329,318,307,299,292,292,295,296,296,297,298,296,298,303,309,315,323,332,340,348,355,361,366,371,375,378,381,384,385,386,387,387,387,387,386,384,382,379,376,371,367,361,355,347,340,332,324,315,309,303,299,296,294,293,293,291,290,287,292,299,308,318,332,348,359,368,376,381,384,387,388,388,388,387,384,380,375,368,359,349,332,319,308,299,292,287,290,291,292,293,294,293,296,300,306,313,322,331,339,347,354,360,366,371,375,378,381,384,386,387,388,388,388,387,386,384,382,379,376,371,366,360,354,347,339,330,322,313,306,300,296,293,292,291,290,288,286,288,294,301,310,321,336,350,357,365,368,364,370,380,384,386,384,379,370,364,367,365,357,350,337,322,311,301,294,288,286,288,289,290,291,292,295,300,305,312,322,331,339,347,355,361,366,371,376,379,383,385,386,388,388,389,388,388,387,385,383,380,377,372,367,361,354,347,339,330,322,312,305,299,295,292,290,289,287,286,286,291,298,305,314,326,339,346,354,364,365,350,349,355,375,384,375,356,348,348,364,363,355,346,340,327,315,306,298,291,286,286,287,288,290,297,320,335,346,313,322,331,339,348,355,362,368,373,377,381,384,386,388,389,389,390,390,389,388,387,384,382,378,373,368,362,355,347,339,330,321,313,346,335,321,297,290,288,287,287,292,298,305,313,321,330,338,344,353,353,351,343,342,352,388,406,392,356,341,343,352,353,352,343,338,330,322,313,305,298,292,287,287,287,289,308,296,311,339,316,323,332,341,349,357,364,370,375,380,383,386,388,389,391,391,392,391,391,390,389,387,384,380,375,370,363,356,349,340,332,323,315,338,312,297,310,292,289,290,294,300,308,316,324,333,338,341,345,352,356,356,352,352,376,416,433,418,379,353,352,356,356,351,345,342,338,332,324,316,308,301,294,290,288,291,310,300,323,352,320,325,334,343,351,359,366,372,377,382,386,389,391,392,393,394,393,393,393,392,392,389,387,383,378,372,366,359,351,343,334,326,320,352,323,300,312,298,296,299,304,311,319,328,338,348,356,359,361,363,365,366,368,375,406,456,483,457,405,376,368,367,366,363,361,359,355,348,338,328,319,311,305,299,295,297,312,293,306,366,325,329,337,346,354,362,369,375,381,386,389,392,395,396,396,396,396,396,396,396,395,393,390,386,382,376,369,362,354,346,338,330,325,368,305,294,313,307,306,310,315,322,331,341,352,364,375,384,390,393,394,392,392,402,456,489,502,488,453,400,391,391,394,393,390,383,374,364,352,341,331,322,315,310,306,306,312,305,368,377,330,335,342,350,358,366,373,380,385,390,394,397,398,399,399,400,400,400,400,399,399,397,394,391,386,380,373,365,358,350,342,335,329,377,368,304,312,323,318,321,327,334,342,352,364,376,388,398,406,412,415,417,418,437,454,454,470,453,454,434,417,417,415,411,405,398,388,376,364,353,343,334,327,321,317,323,335,325,373,335,336,342,348,356,363,371,379,386,391,396,400,402,403,404,404,403,403,403,403,404,403,402,400,396,392,386,379,371,363,356,349,342,337,334,374,320,335,338,331,335,340,346,355,365,375,387,399,411,422,429,433,438,445,456,469,501,491,501,467,455,444,436,433,429,421,411,398,387,375,365,355,347,340,335,331,337,372,380,341,343,346,352,358,365,372,379,387,394,400,405,408,410,410,410,409,408,408,408,409,410,410,410,408,405,400,394,387,379,372,365,358,352,347,343,341,380,372,347,348,352,357,363,371,379,388,398,410,424,437,448,459,468,479,500,514,519,519,518,513,499,477,468,458,447,437,424,409,398,388,379,371,364,358,353,348,347,377,352,353,357,361,366,372,378,385,393,400,407,414,418,421,422,422,420,418,416,415,416,418,420,422,422,421,418,414,408,400,393,385,378,372,367,361,357,354,352,378,367,370,375,380,387,393,400,407,414,424,437,454,473,485,487,514,541,560,568,569,569,561,542,512,486,484,472,454,437,424,414,407,401,394,387,381,376,371,367,377,373,374,378,383,388,393,400,407,415,423,431,439,445,449,449,446,442,438,433,432,433,438,443,447,449,449,445,440,432,424,415,408,400,394,388,383,379,375,374,377,386,395,402,408,414,420,426,431,438,446,460,478,496,512,525,538,552,562,574,578,573,562,552,538,526,512,496,478,459,445,437,431,426,420,414,409,403,396,387,404,402,405,410,415,421,428,435,444,455,466,479,491,502,509,511,507,497,486,477,473,477,486,498,507,511,510,503,491,478,466,455,444,436,428,422,416,410,405,402,404,412,421,429,437,443,448,453,458,465,473,486,501,517,533,552,570,588,600,607,608,606,600,587,571,553,534,517,501,486,473,464,458,453,448,443,437,429,421,412,434,437,444,452,460,468,478,490,505,526,562,720,712,705,699,693,690,687,685,684,684,684,685,687,690,693,698,705,712,721,561,524,504,489,478,468,460,452,444,438,434,436,441,448,455,462,469,477,487,497,506,516,529,543,558,573,586,597,605,609,610,609,605,596,585,573,558,543,528,515,505,496,486,476,468,461,454,447,441,435,473,484,497,509,520,534,556,750,740,730,721,713,705,699,693,688,684,681,679,678,678,678,679,681,684,688,693,699,705,713,721,730,740,750,555,533,519,508,496,484,473,465,463,465,468,472,478,484,492,500,510,521,533,545,557,570,580,587,591,594,594,594,592,587,579,569,557,544,532,520,509,500,491,484,478,472,468,465,464,466,539,557,576,597,631,763,752,741,732,724,716,709,703,697,693,689,685,683,681,680,679,680,681,683,685,689,693,697,703,709,716,724,732,741,752,762,627,596,575,558,539,520,505,496,492,492,495,498,503,508,515,523,530,538,546,553,559,563,565,567,567,566,565,563,559,553,546,538,530,522,515,509,503,499,495,494,494,498,507,521,640,677,777,771,761,752,743,735,728,722,716,710,705,700,697,693,691,689,687,686,686,686,687,689,691,693,697,700,705,710,715,721,728,735,743,752,761,771,776,671,638,613,589,569,552,540,533,530,530,531,534,537,541,544,548,551,554,556,557,558,559,558,557,556,554,551,549,545,541,538,534,532,531,531,535,541,553,569,590,613,782,774,767,759,752,746,740,734,729,724,719,715,711,708,705,702,700,699,697,697,697,697,697,699,700,702,705,707,711,715,719,724,729,734,740,746,752,759,767,774,782,787,762,719,687,655,622,601,588,582,579,577,578,578,580,582,584,586,588,589,589,589,589,588,586,584,582,581,579,579,580,584,591,604,626,659,692,723,767,788,769,764,759,754,750,746,741,738,734,730,727,724,722,719,717,716,714,713,712,712,712,712,712,713,714,716,717,720,722,724,727,730,734,738,742,746,750,754,759,764,768,773,778,783,787,792,796,800,803,803,744,666,655,649,646,644,643,643,643,643,643,643,643,644,644,646,647,650,655,665,784,804,803,800,796,792,788,783,778,773,761,759,757,754,752,750,748,746,744,742,740,739,738,736,735,734,733,733,732,732,732,732,732,733,734,734,735,736,738,739,740,742,744,746,748,750,752,754,757,759,761,764,766,768,771,773,775,777,779,781,783,785,786,788,789,790,791,792,792,792,793,792,792,792,791,790,789,788,786,785,783,781,779,777,775,773,771,768,766,764,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759,759]);
  const {sqrt,cos,sin,PI,abs,max,min,floor,exp} = Math;
  const clip = (x,a,b) => min(max(x,a),b);
  const smooth = x => (x=clip(x,0,1),x*x*(3-2*x));
  const pair=['L01.06','R01.06'];
  const distance=(p,q)=>sqrt((p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2);
  function rng(seed) {
    let k=seed>>>0;
    return function(){
      k=(k+0x6D2B79F5)|0;
      let v=Math.imul(k^(k>>>15),k|1);
      v^=v+Math.imul(v^(v>>>7),v|61);
      return (((v^(v>>>14))>>>0)/2147483648)-1;
    }
  }
  // For legacy partial inventory requests preserve both crown IDs, then
  // use farthest-point sampling to avoid bald
  // regions. This is nested thinning of a fixed 134-section inventory.
  function choose(slots,count) {
    if(count>=slots.length)return slots;
    const keep=new Set(), gaps=slots.map(()=>Infinity);
    for(let n=0;n<count;n++) {
      const k=n<2?slots.findIndex(x=>x.id===pair[n]):gaps.indexOf(max(...gaps));
      keep.add(k);
      slots.forEach((s,i)=>{gaps[i]=min(gaps[i],distance(s.p,slots[k].p))});
    }
    return slots.filter((s,i)=>keep.has(i));
  }
  if(!global.LocLabSkin && typeof require==='function')require('./lab/skin.cjs');
  const sdf=global.LocLabSkin;
  // Trilinear distance and its analytic gradient on the triangle-distance
  // lattice. No angular cut-off where a second surface hides behind the jaw.
  function meshSupport(p,r,shape,move){
    const {d,size,min:lo,step}=sdf,n=size[0],b=n*size[1];
    const x=(p[0]/shape.width-lo[0])/step,y=((p[1]-8)/shape.depth+8-lo[1])/step,z=(p[2]-lo[2])/step;
    const i=floor(x),j=floor(y),k=floor(z);
    if(i<0||j<0||k<0||i>=n-1||j>=size[1]-1||k>=size[2]-1)return 0;
    const l=i+n*j+b*k,u=x-i,t=y-j,w=z-k;
    const a=d[l],e=d[l+n],c=d[l+b],f=d[l+n+b];
    const da=d[l+1]-a,de=d[l+n+1]-e,dc=d[l+b+1]-c,df=d[l+n+b+1]-f;
    const A=a+u*da,B=e+u*de,C=c+u*dc,D=f+u*df;
    const low=A+t*(B-A),high=C+t*(D-C),gap=(low+w*(high-low))*.125;
    if(gap>r*1.3)return 0;
    const nx=((1-w)*((1-t)*da+t*de)+w*((1-t)*dc+t*df))/shape.width,
          ny=((1-w)*(B-A)+w*(D-C))/shape.depth,nz=high-low;
    const len=sqrt(nx*nx+ny*ny+nz*nz);
    const scale=(shape.width===1&&shape.depth===1)?1:sqrt((nx*shape.width)**2+(ny*shape.depth)**2+nz*nz)/(len||1);
    const intrusion=max(0,r-gap*(scale||1));
    if(move&&intrusion&&len>1e-6){
      const push=intrusion/len;
      p[0]+=push*nx;p[1]+=push*ny;p[2]+=push*nz;
    }
    return intrusion;
  }
  // The living scalp of the case, or null for a head that does not give way.
  // It is only set while one of the functions below runs with it (`withSkin`).
  let skin=null;
  const lifted=[0,0,0],resting=[0,0,0],upward=[0,0,0];
  /** Runs a piece of work with a scalp that can move.
   * @param {(object|null)} scalp - {lift(p,out), rootOf(id)} of lab/scalp/index.js, or null [none]
   * @param {Function} work - what to do meanwhile [none]
   * @returns {*} result of work
   * @equation none, bookkeeping
   * @source this file
   * @limits none
   */
  function withSkin(scalp,work){
    const before=skin;
    skin=scalp??null;
    try{return work()}finally{skin=before}
  }
  /** Where the root of a loc is now.
   * @param {object} s - guide: id, p = root at rest [mm]
   * @returns {number[]} place of the root [mm]
   * @equation origin + shift + matrix (p - origin), the rigid movement of its neck
   * @source rootOf in lab/scalp/index.js
   * @limits none
   */
  function rootNow(s){
    const at=skin?.rootOf(s.id);
    if(!at)return s.p;
    const {origin:o,shift:d,matrix:M}=at,x=s.p[0]-o[0],y=s.p[1]-o[1],z=s.p[2]-o[2];
    return [o[0]+d[0]+M[0]*x+M[1]*y+M[2]*z,o[1]+d[1]+M[3]*x+M[4]*y+M[5]*z,o[2]+d[2]+M[6]*x+M[7]*y+M[8]*z];
  }
  /** Direction in which the scalp of a loc faces now.
   * @param {object} s - guide: id, n = direction at rest [none]
   * @returns {number[]} the direction, as long as n; the same list is used again by the next call [none]
   * @equation matrix n
   * @source rootOf in lab/scalp/index.js
   * @limits none
   */
  function normalNow(s){
    const at=skin?.rootOf(s.id);
    if(!at)return s.n;
    const M=at.matrix,[x,y,z]=s.n;
    upward[0]=M[0]*x+M[1]*y+M[2]*z;upward[1]=M[3]*x+M[4]*y+M[5]*z;upward[2]=M[6]*x+M[7]*y+M[8]*z;
    return upward;
  }
  /** Can a round piece of hair touch the skin, wherever the skin is now? A quick test that never misses a contact.
   * @param {number[]} p - middle of the piece [mm]
   * @param {number} r - its radius with any margin [mm]
   * @param {object} shape - width and depth factor of the head, crop [ratio, see `cloud`]
   * @param {number} most - largest movement of the skin anywhere [mm]
   * @param {number} i - number of the joint in a running case, see `liftAt`, or -1 [none]
   * @returns {boolean} false when the resting skin is further away than the piece and the movement together
   * @equation distance from the resting head > 1.3 (r + most); a joint that was further away than that by x stays out of reach until it has moved by x / 1.5
   * @source `meshSupport`, which leaves out pieces in the same way
   * @limits only for the scanned head; a crop has two locs and is always looked at closely
   */
  function inReach(p,r,shape,most,i=-1){
    if(!shape.meshField||shape.patch||!sdf)return true;
    const near=1.3*(r+most),k=3*i;
    if(notes&&i>=0){
      const {from,free}=notes,x=p[0]-from[k],y=p[1]-from[k+1],z=p[2]-from[k+2],left=free[i]-near;
      if(left>0&&2.25*(x*x+y*y+z*z)<left*left)return false;
    }
    const gap=restingGap(p,shape);
    if(notes&&i>=0){const {from,free}=notes;from[k]=p[0];from[k+1]=p[1];from[k+2]=p[2];free[i]=gap}
    return gap<=near;
  }
  /** Distance of a point from the scanned head at rest.
   * @param {number[]} p - the point [mm]
   * @param {object} shape - width and depth factor of the head [ratio]
   * @returns {number} distance, negative inside, at most 15.875; outside the scanned box it is that or more [mm]
   * @equation trilinear reading of the distance field
   * @source `meshSupport`
   * @limits the field knows no distances above 15.875 mm
   */
  function restingGap(p,shape){
    const {d,size,min:lo,step}=sdf,n=size[0],b=n*size[1];
    const x=(p[0]/shape.width-lo[0])/step,y=((p[1]-8)/shape.depth+8-lo[1])/step,z=(p[2]-lo[2])/step;
    const i=floor(x),j=floor(y),k=floor(z);
    if(i<0||j<0||k<0||i>=n-1||j>=size[1]-1||k>=size[2]-1)return 127/8;
    const l=i+n*j+b*k,u=x-i,t=y-j,w=z-k;
    const A=d[l]+u*(d[l+1]-d[l]),B=d[l+n]+u*(d[l+n+1]-d[l+n]),C=d[l+b]+u*(d[l+b+1]-d[l+b]),D=d[l+n+b]+u*(d[l+n+b+1]-d[l+n+b]);
    const low=A+t*(B-A),high=C+t*(D-C);
    return (low+w*(high-low))*.125;
  }
  // How the skin under every joint has moved, noted for one step of a running case (`dynamics`), or null.
  let notes=null;
  const nearby=.15**2;
  /** Movement of the skin that lies under a point now.
   * @param {number[]} p - the point [mm]
   * @param {number} i - number of the joint that asks, so that the answer can be used again, or -1 [none]
   * @returns {boolean} false when the skin there has not moved; `lifted` holds the movement [mm]
   * @equation the noted movement counts while the joint is less than 0.15 mm from where it was noted
   * @source `lift` in lab/scalp/index.js
   * @limits a noted movement is off by at most 0.15 mm times the slope of the skin; contacts keep a margin of 0.025 to 0.55 mm. The notes are thrown away before every step, so that a recording can be replayed
   */
  function liftAt(p,i){
    if(!notes||i<0)return skin.lift(p,lifted);
    const {at,by,known}=notes,k=3*i,x=p[0]-at[k],y=p[1]-at[k+1],z=p[2]-at[k+2];
    if(known[i]&&x*x+y*y+z*z<nearby){lifted[0]=by[k];lifted[1]=by[k+1];lifted[2]=by[k+2];return known[i]===2}
    const moved=skin.lift(p,lifted);
    at[k]=p[0];at[k+1]=p[1];at[k+2]=p[2];by[k]=lifted[0];by[k+1]=lifted[1];by[k+2]=lifted[2];known[i]=moved?2:1;
    return moved;
  }
  /** How far the tissue at a point of a cut-out block goes along with the skin above it.
   * @param {number[]} p - the point, where the tissue is now [mm]
   * @param {number[]} moved - movement of the skin there [mm]
   * @param {object} shape - crop with `deep`, see `ground` [none]
   * @returns {number} 1 from the skin down to the lower face of the galea, 0 from the loose layer down [share]
   * @equation 1 - (depth - galea) / (loose - galea); depth along the line to the middle of the head, below the skin where it is now
   * @source `tissueShift` in lab/scalp/skin-material.js, which draws the cut faces by the same rule
   * @limits the drawn movement also spreads out sideways on its way down, this one does not
   */
  function goesAlong(p,moved,shape){
    const x=(p[0]-moved[0])/shape.width,y=(p[1]-moved[1]-8)/shape.depth,z=p[2]-moved[2]-53,rho=sqrt(x*x+y*y)||1e-6,d=sqrt(rho*rho+z*z)||1e-6;
    const scale=40/PI,u=(Math.atan2(y,x)*scale+80)%80,v=min(39.999999,Math.atan2(rho,z)*scale),i=floor(u),j=floor(v),f=u-i,g=v-j,k=i+j*80,h=i===79?k-79:k+1;
    const l=shell[k]+f*(shell[h]-shell[k]),m=shell[k+80]+f*(shell[h+80]-shell[k+80]),depth=(l+g*(m-l))*.25-d;
    const across=Math.atan2(x,sqrt(y*y+z*z)),back=Math.atan2(y,z),far=([a,b])=>(across-a)**2+(back-b)**2;
    const {galea,loose}=shape.deep[shape.patchBoxes.reduce((best,box,n,all)=>far(box)<far(all[best])?n:best,0)];
    return 1-clip((depth-galea)/(loose-galea),0,1);
  }
  /** Contact of a round piece of hair with the skin, where the skin is now.
   * @param {number[]} p - middle of the piece, moved out when `move` is set [mm]
   * @param {number} r - its radius with any margin [mm]
   * @param {object} shape - width and depth factor of the head, crop [ratio, see `cloud`]
   * @param {boolean} move - true to push the piece out [none]
   * @param {number} i - number of the joint in a running case, see `liftAt`, or -1 [none]
   * @returns {number} how deep it was in the skin [mm]
   * @equation depth(p) = depth on the resting head at p - D, D = movement of the skin that now lies under p, or of the deeper tissue at the side of a block, see `goesAlong`
   * @source a surface that is carried along by a movement field (geometry)
   * @limits the push goes along the direction of the resting skin, not of the tilted one; the difference is below 1 mm for tilts up to 30 degrees at the depths of one step. Movements of less than 0.01 mm everywhere count as none: contacts keep a margin of 0.025 to 0.22 mm
   */
  function support(p,r,shape,move,i=-1) {
    if(!skin||!(skin.most>.01))return headSupport(p,r,shape,move);
    if(!inReach(p,r,shape,skin.most,i))return 0;
    if(!liftAt(p,i))return headSupport(p,r,shape,move);
    const share=shape.deep?goesAlong(p,lifted,shape):1,x=share*lifted[0],y=share*lifted[1],z=share*lifted[2];
    resting[0]=p[0]-x;resting[1]=p[1]-y;resting[2]=p[2]-z;
    const depth=headSupport(resting,r,shape,move);
    if(move&&depth>0){p[0]=resting[0]+x;p[1]=resting[1]+y;p[2]=resting[2]+z}
    return depth;
  }
  // Return inward intrusion depth measured along the interpolated shell normal.
  // Write the normal if moving the point. The crop uses its local tangent plane
  // with a curvature correction and finite footprint.
  function headSupport(p,r,shape,move) {
    if(shape.meshField&&!shape.patch&&sdf)return meshSupport(p,r,shape,move);
    const x=p[0]/shape.width, y=(p[1]-8)/shape.depth, z=p[2]-53;
    let nx,ny,nz,gap;
    const boxes=shape.patchBoxes;
    // The crop is a finite 2.5 mm shell, or a block as thick as `deep` tells. Give a contact
    // sphere a rounded transition from the scalp normal to the side or underside of the cut.
    let side=Infinity,sx=0,sy=0,sz=0,thick=2.5;
    if(boxes?.length){
      const rho=sqrt(y*y+z*z)||.001,d=sqrt(rho*rho+x*x)||.001;
      if(d<40-r)return 0;
      const u=Math.atan2(x,rho),a=Math.atan2(y,z);
      for(const box of boxes){
        let da=a-box[1];
        if(da>PI)da-=2*PI;if(da<-PI)da+=2*PI;
        const ux=(abs(u-box[0])-abs(box[2])*.5)*d,ay=(abs(da)-abs(box[3])*.5)*rho;
        const ax=max(0,ux),by=max(0,ay),dist=sqrt(ax*ax+by*by);
        if(dist<side){
          side=dist;
          if(shape.deep)thick=shape.deep[boxes.indexOf(box)].thick;
          const m=(u<box[0]?-1:1)*ax/(dist||1),n=(da<0?-1:1)*by/(dist||1);
          sx=m*rho/d;sy=(n*z-m*x*y/d)/rho;sz=(-n*y-m*x*z/d)/rho;
        }
      }
      if(side>r*1.25)return 0;
      if(shape.deep&&side===0){
        // From inside a block the nearest way out can lead through one of its sides, where no other piece goes on.
        side=-Infinity;
        for(const box of boxes){
          let da=a-box[1];
          if(da>PI)da-=2*PI;if(da<-PI)da+=2*PI;
          const du=u-box[0],hu=abs(box[2])*.5,ha=abs(box[3])*.5;
          if(abs(du)>hu||abs(da)>ha)continue;
          for(let k=0;k<4;k++){
            const sign=k&1?1:-1,left=k<2?(hu-sign*du)*d:(ha-sign*da)*rho;
            if(-left<=side)continue;
            const U=k<2?box[0]+sign*(hu+.002):u,A=k<2?a:box[1]+sign*(ha+.002);
            if(boxes.some(o=>o!==box&&abs(U-o[0])<=abs(o[2])*.5&&abs(A-o[1])<=abs(o[3])*.5))continue;
            side=-left;
            const m=k<2?sign:0,n=k<2?0:sign;
            sx=m*rho/d;sy=(n*z-m*x*y/d)/rho;sz=(-n*y-m*x*z/d)/rho;
          }
        }
      }
    }
    if(shape.patch && !boxes?.length) {
      if(abs(x)>20+r || abs(y-13)>12+r || z<82)return 0;
      nx=x/94;ny=y/115;nz=1;
      gap=z-93.6+x*nx*.5+y*ny*.5;
    } else {
      const rho2=x*x+y*y, rho=sqrt(rho2)||1e-6, d=sqrt(rho2+z*z)||1e-6;
      if(d>202+r || (z>0 && d>119+r) || (rho>124+r))return 0;
      const scale=40/PI, u=(Math.atan2(y,x)*scale+80)%80;
      const v=min(39.999999,Math.atan2(rho,z)*scale);
      const i=floor(u),j=floor(v), f=u-i,g=v-j;
      const k=i+j*80, h=i===79?k-79:k+1;
      const a=shell[k], b=shell[h], c=shell[k+80], e=shell[h+80];
      const l=a+f*(b-a),m=c+f*(e-c);
      gap=d-(l+g*(m-l))*.25;
      if(boxes?.length && gap<-(r+.5+thick)*2)return 0;
      // A conservative curved ear pad catches grazing paths at the lateral
      // overhang, where a single radial hit can miss an outer surface.
      if(!boxes?.length && abs(x)>59 && abs(y-14)<26+r && abs(z+32)<36+r) {
        const offset=y-14-.21*(z+32), u=offset/15, v=(z+29)/26;
        const head=83.6-6.2*u*u-6.4*v*v;
        const side=abs(x)-head;
        if(side<gap && abs(u)<1.52 && abs(v)<1.3) {
          nx=(x<0?-1:1)/shape.width;ny=.83*u/shape.depth;nz=.492*v-.174*u;
          const len=sqrt(nx*nx+ny*ny+nz*nz);
          const intrusion=max(0,r-side/len);
          if(move && intrusion>0) {
            p[0]+=nx*intrusion/len;p[1]+=ny*intrusion/len;p[2]+=nz*intrusion/len;
          }
          return intrusion;
        }
      }
      if(gap>r*2+2)return 0;
      const dx=x/rho,dy=y/rho;
      const az=clip(((1-g)*(b-a)+g*(e-c))*.25*scale/rho,-2,2);
      const po=clip((m-l)*.25*scale/d,-2,2);
      nx=(x-po*z*dx)/d+az*dy;
      ny=(y-po*z*dy)/d-az*dx;
      nz=(z+po*rho)/d;
    }
    if(shape.deep){
      // Distance to the surface of the block: to its top, its underside or its nearest side.
      const size=sqrt(nx*nx+ny*ny+nz*nz)||1,g=gap/size;
      nx/=size;ny/=size;nz/=size;
      if(side>0){
        const v=g>0?g:max(0,-g-thick),s=g>0?v:-v,sigma=sqrt(side*side+v*v);
        nx=(sx*side+nx*s)/sigma;ny=(sy*side+ny*s)/sigma;nz=(sz*side+nz*s)/sigma;gap=sigma;
      }else if(g>=0||g>=-thick/2&&g>=side)gap=g;
      else if(g<=-thick||-thick-g>=side){gap=-g-thick;nx=-nx;ny=-ny;nz=-nz}
      else{gap=side;nx=sx;ny=sy;nz=sz}
    }else if(boxes?.length){
      if(gap<-1.25){gap=-gap-2.5;nx=-nx;ny=-ny;nz=-nz}
      if(side>0){
        const dn=max(gap,0),sigma=sqrt(side*side+dn*dn),k=dn/(sqrt(nx*nx+ny*ny+nz*nz)||1);
        nx=(sx*side+nx*k)/sigma;ny=(sy*side+ny*k)/sigma;nz=(sz*side+nz*k)/sigma;gap=sigma;
      }
    }
    nx/=shape.width;ny/=shape.depth;
    const norm=sqrt(nx*nx+ny*ny+nz*nz)||1;
    const intrusion=max(0,r-gap/norm);
    if(move && intrusion>0){
      const a=intrusion/norm;
      p[0]+=nx*a;p[1]+=ny*a;p[2]+=nz*a;
    }
    return intrusion;
  }
  function preset(s,o) {
    // Independent seeded traits and optional pinned dimensions for this cell.
    if(s.traits)o={...o,growth:s.traits.growth};
    const strength=o.variation, seed=((s.seed||0)+Math.imul(o.seed-2026,0x9e3779b1))>>>0;
    const rand=rng(seed), p=s.p.slice(),n=s.n.slice();
    const phaseScale=PI*smooth(strength/.25);
    const phase=rand()*phaseScale, q=rand()*phaseScale, phi=rand()*phaseScale;
    const a=s.box?.[1]??Math.atan2(p[1]-8,p[2]-53), sign=p[0]<0?-1:1;
    const nominalL=o.length*(1+(o.lengthSpread??strength)*(.22*rand()+.052*cos(a)+.045*sin(phase)-.12*max(-a-.12,0)));
    const nominalR=o.diameter*.5*(1+.23*rand()*(o.diameterSpread??strength));
    // A loc of the growth engine brings its length and its half width at every joint.
    const own=s.body,L=own?own.length:s.local?.length??s.growthLength??nominalL, r=own?own.half:s.local?.diameter?s.local.diameter*.5:nominalR;
    const N=own?own.radii.length-1:Math.ceil(L/clip(r*1.35,3.5,5)), h=L/N;
    const line=[p.slice()], radii=[r*.07];
    const style=.52+o.part*.73;
    // A combed part runs from the forehead to the whorl (v = 0.82). Behind it nothing parts the hair, so grown locs hang straight down there, each a little to one side.
    const behind=own?smooth((a-.45)/.5):0;
    const bx=.86*n[0]+sign*style*(.79+.20*cos(4*a))*(1-.9*behind)+.33*strength*rand()*(1+behind);
    const by=.86*n[1]+.42+.65*sin(a)+strength*(.42*rand()+.25*sin(3*a+phase)+.18*cos(5*a+o.seed*.714));
    const bz=.86*n[2]+.04+.15*strength*rand();
    const lift=1/(sqrt(bx*bx+by*by+bz*bz)||1);
    let vx=bx*lift, vy=by*lift, vz=bz*lift;
    const bend=o.bend*(1+strength*rand()*.46), wave=.095+.039*rand();
    const scale=19+1.25*r+max(0,o.diameter-8)*3.5*min(o.gravity/9.81,1.8)+strength*rand()*7+.22*o.growth;
    let driftX=0,driftY=0,driftZ=0;
    for(let i=1;i<=N;i++){
      const x=i*h,t=i/N;
      let profile=1+strength*(.075*sin(x*.24+q)+.054*cos(x*.51+phi)+.04*rand());
      if(o.stage===0)profile+=.095*sin(1.02*x+q);
      if(o.stage===1)profile+=.28*exp(-(((t-.6-.14*sin(phi))/.115)**2));
      if(o.stage===2)profile+=.11*sin(x*.18+phase);
      if(o.stage===4)profile+=.09*smooth((t-.74)/.22);
      const rr=own?min(x*.76,own.radii[i]):min(x*.76,r*profile*(.07+.93*smooth((x-.8)/(o.growth+.7)))*(.09+.91*smooth((L-x)/max(2.3,1.55*r))));
      radii.push(rr);
      // A load-dependent intrinsic tangent, with correlated deviations on
      // three scales. Keeping this in arclength avoids tip-dependent noise.
      const load=o.gravity/9.81*(x/scale)**1.48;
      const amp=bend*(.24+.22*strength)*(1+.56*load);
      driftX=.7*driftX+.39*rand();driftY=.7*driftY+.39*rand();driftZ=.7*driftZ+.39*rand();
      let dx=bx*lift+amp*(sin(x*wave+phase)+.35*sin(.32*x+q)+driftX);
      let dy=by*lift+amp*(cos(x*wave*.84+phi)+.4*cos(.31*x+phase)+driftY);
      let dz=bz*lift-load+amp*(.79*sin(.12*x+q)+driftZ);
      let l=1/(sqrt(dx*dx+dy*dy+dz*dz)||1);
      vx=.50*(vx+dx*l);vy=.50*(vy+dy*l);vz=.50*(vz+dz*l);
      l=h/(sqrt(vx*vx+vy*vy+vz*vz)||1);
      const prev=line[i-1],pt=[prev[0]+l*vx,prev[1]+l*vy,prev[2]+l*vz];
      for(let j=0;j<3;j++){
        if(!support(pt,rr+.85,o,true))break;
        const w=h/(distance(pt,prev)||1);
        for(let k=0;k<3;k++)pt[k]=prev[k]+(pt[k]-prev[k])*w;
      }
      vx=(pt[0]-prev[0])/h;vy=(pt[1]-prev[1])/h;vz=(pt[2]-prev[2])/h;
      line.push(pt);
    }
    // Of a grown loc also what lies in the cut at every joint: hair [mm^3 per mm of loc], share of it, holds between the hairs [per mm of hair], dry weight [g per mm of loc] and dry stiffness against bending [N mm^2].
    const inside=own?{inside:{area:own.area,packing:own.packing,holds:own.holds,mass:own.mass,bend:own.bend},...(own.beads?.length?{beads:own.beads}:{})}:{}; // `beads`: see lab/hair/beads.js
    return {id:s.id,p,n,seed,r,L,line,radii,...inside,...(s.traits?{traits:s.traits,offset:s.offset}:{}),box:s.box?.slice(),patch:!!o.patch,width:o.width,depth:o.depth};
  }

  // Locs that have grown together run side by side as far as that goes: every
  // guide takes the mean direction of itself and of the neighbours that hold it
  // at that distance from the skin. Repeated, the directions even out over the
  // joined part of the head. Guides that are joined with nobody stay as they are.
  function together(strands,slots) {
    const bound=new Map(slots.filter(s=>s.body?.joined?.length).map(s=>[s.id,s.body.joined]));
    if(!bound.size)return;
    const place=new Map(strands.map((h,i)=>[h.id,i])),step=strands.map(h=>h.L/(h.line.length-1));
    let way=strands.map(h=>h.line.slice(1).map((q,i)=>q.map((v,k)=>v-h.line[i][k])));
    const unit=v=>{const l=1/(sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2])||1);return v.map(x=>x*l)};
    way=way.map(l=>l.map(unit));
    for(let round=0;round<8;round++)way=way.map((own,i)=>{
      const beside=(bound.get(strands[i].id)??[]).filter(([id])=>place.has(id)).map(([id,mm])=>({mm,g:place.get(id)}));
      if(!beside.length)return own;
      return own.map((d,j)=>{
        const x=(j+.5)*step[i],sum=d.slice();
        for(const {mm,g} of beside){
          const w=smooth((mm-x)/10+.5);
          if(!(w>0))continue;
          const t=clip(x/step[g]-.5,0,way[g].length-1),a=floor(t),b=min(way[g].length-1,a+1);
          for(let k=0;k<3;k++)sum[k]+=w*(way[g][a][k]+(t-a)*(way[g][b][k]-way[g][a][k]));
        }
        return unit(sum);
      });
    });
    strands.forEach((h,i)=>{
      if(!bound.has(h.id))return;
      for(let j=1;j<h.line.length;j++)for(let k=0;k<3;k++)h.line[j][k]=h.line[j-1][k]+step[i]*way[i][j-1][k];
    });
  }

  // Locs that somebody has combined are one body from some height on. From there
  // on their guides run on one line, the mean of them all, and each loc is its
  // share of the round body: `part` of a guide, see `inPart` in lab/hair/shape.js.
  //   from   where the guide has come to the common line [mm from the skin]
  //   along  place of every joint on the common line [mm]
  //   side   direction from the common line to the middle of its own share, there
  //   weight, share, turn  at every joint: how much it is a share of the body and
  //          not round by itself, how large its share is, and how far that share
  //          has turned away from `side` [rad]
  //   wide   at every joint: half width of the body against that of the loc
  //   pieces first and last piece of the guide that lie in the others
  //   with   the other locs of the body
  // Roots keep their places. A guide that stands aside has to come over first, in
  // an even bend of at least `bend` times that way.
  const bend=1.5,gentle=cos(40*PI/180);
  // Sharpest turn of a line within one step of a guide, as a cosine.
  const evenness=(path,step)=>{
    let least=1;
    for(let i=1,j=1;j<path.length;j++){
      while(path[j].y-path[i].y>step)i++;
      let dot=0,a=0,b=0;for(let k=0;k<3;k++){const u=path[i].at[k]-path[i-1].at[k],v=path[j].at[k]-path[j-1].at[k];dot+=u*v;a+=u*u;b+=v*v}
      least=min(least,dot/(sqrt(a*b)||1));
    }
    return least;
  };
  function unite(strands,slots,settings) {
    const o={width:1,depth:1,...settings};
    const bound=new Map(slots.filter(s=>s.body?.one?.length).map(s=>[s.id,s.body.one]));
    if(!bound.size)return [];
    const place=new Map(strands.map((h,i)=>[h.id,i])),seen=new Set(),bodies=[];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],minus=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    const unit=v=>{const l=1/(sqrt(dot(v,v))||1);return v.map(x=>x*l)},across=(v,t)=>{const d=dot(v,t);return v.map((x,k)=>x-d*t[k])};
    const on=(line,step,x)=>{const t=clip(x/step,0,line.length-1),i=min(line.length-2,floor(t)),f=t-i;return line[i].map((v,k)=>v+f*(line[i+1][k]-v))};
    for(const first of bound.keys()){
      if(seen.has(first)||!place.has(first))continue;
      const group=[first];seen.add(first);
      for(const id of group)for(const [other] of bound.get(id)??[])if(place.has(other)&&!seen.has(other)){seen.add(other);group.push(other)}
      let all=group.map(id=>{
        const h=strands[place.get(id)],own=(bound.get(id)??[]).filter(([other])=>group.includes(other));
        return {h,step:h.L/(h.line.length-1),area:h.r*h.r,from:min(...own.map(x=>x[1])),to:max(...own.map(x=>x[2]))};
      });
      // The common line begins in the middle between the roots and takes the mean direction of the guides that reach so far.
      let middle,line;
      for(;;){
        const sum=all.reduce((a,m)=>a+m.area,0);if(all.length<2)break;
        middle=[0,1,2].map(k=>all.reduce((a,m)=>a+m.area*m.h.line[0][k],0)/sum);
        for(const m of all)m.way=max(m.from,bend*distance(m.h.line[0],middle));
        const near=all.filter(m=>m.way<.8*min(m.h.L,m.to));
        if(near.length===all.length)break;
        all=near;
      }
      if(all.length<2)continue;
      const most=max(...all.map(m=>m.h.L)),thick=x=>sqrt(all.reduce((a,m)=>a+(x<m.h.L?on(m.h.radii.map(r=>[r,0,0]),m.step,x)[0]**2:0),0));
      line=[middle];let way=null;
      for(let z=1;z<1.1*most+4;z++){
        const d=[0,0,0];
        for(const m of all){const x=min(z-.5,m.h.L-.5*m.step),w=m.area*(smooth((m.h.L-z)/10)+1e-6),i=min(m.h.line.length-2,floor(x/m.step)),e=unit(minus(m.h.line[i+1],m.h.line[i]));for(let k=0;k<3;k++)d[k]+=w*e[k]}
        way=way?unit(way.map((x,k)=>.8*x+.2*unit(d)[k])):unit(d);
        const prev=line[z-1],pt=prev.map((x,k)=>x+way[k]);
        for(let j=0;j<3;j++){if(!support(pt,min(z*.76,thick(z))+.85,o,true))break;const w=1/(distance(pt,prev)||1);for(let k=0;k<3;k++)pt[k]=prev[k]+(pt[k]-prev[k])*w}
        way=unit(minus(pt,prev));line.push(pt);
      }
      const at=y=>on(line,1,y),along=y=>{const i=clip(floor(y),0,line.length-2);return unit(minus(line[i+1],line[i]))};
      // All come to the same place of it, each in an even bend with as much hair as the bend needs.
      const bent=(m,low)=>{
        const start=m.h.line[0],out=unit(minus(m.h.line[1],start)),end=at(low),t=along(low),chord=distance(end,start),path=[{at:start.slice(),y:0}];
        for(let i=1;i<=32;i++){
          const f=i/32,f2=f*f,f3=f2*f,a=2*f3-3*f2+1,b=(f3-2*f2+f)*chord,d=f3-f2,pt=start.map((x,k)=>a*x+b*out[k]+(1-a)*end[k]+d*chord*t[k]),last=path[i-1];
          if(i<32)support(pt,min(.76*last.y,on(m.h.radii.map(r=>[r,0,0]),m.step,last.y)[0])+.85,o,true);
          path.push({at:pt,y:last.y+distance(pt,last.at)});
        }
        return path;
      };
      let low=bend*max(...all.map(m=>distance(m.h.line[0],middle)));
      while(low<.7*most&&all.some(m=>bent(m,low)[32].y<m.from))low++;
      for(const m of all){
        // A root under the body comes to it further out, where the bend is not sharper than that of a loc by itself.
        let best=-2;for(let c=low;best<gentle&&c<min(line.length-2,low+20);c++){const path=bent(m,c),even=evenness(path,m.step);if(even>best+.01){best=even;m.low=c;m.path=path}}
        m.meet=m.path[32].y;for(const p of m.path)p.y+=m.low-m.meet;
        for(let y=floor(m.low)+1;y<line.length;y++)if(y>m.low+.2)m.path.push({at:at(y),y});
      }
      // Each loc lies on the side of its own root. Where the body lies over, the loc whose root is further back lies on top.
      const t0=along(low),n=unit(all.reduce((a,m)=>a.map((x,k)=>x+m.area*m.h.n[k]),[0,0,0])),top=unit(across(n,t0));
      for(const m of all){const d=minus(m.h.line[0],middle),b=dot(d,t0);m.lies=across(d,t0).map((x,k)=>x-b*top[k])}
      const U=unit(all.reduce((a,m)=>dot(m.lies,m.lies)>dot(a,a)?m.lies:a,[0,0,0])),V=[t0[1]*U[2]-t0[2]*U[1],t0[2]*U[0]-t0[0]*U[2],t0[0]*U[1]-t0[1]*U[0]];
      for(const m of all)m.angle=angleOf(dot(m.lies,U),dot(m.lies,V));
      all.sort((a,b)=>a.angle-b.angle);
      for(const m of all){
        const {h,step,path}=m,c=cos(m.angle),s=sin(m.angle);let side=U.map((x,k)=>x*c+V[k]*s);side=unit(across(side,t0));
        // Carried along the common line, without a turn about it, to the place where this one comes to it.
        for(let y=low+1;y<m.low;y++)side=unit(across(side,along(y)));
        side=m.side=unit(across(side,along(m.low)));
        // Past the place up to which they are one body, the ends lie side by side.
        const half=(o,x)=>o.h.radii[min(o.h.radii.length-1,Math.round(x/o.step))];
        for(const p of path){const x=p.y-m.low+m.meet,far=min(x-m.to,1.1*max(...all.map(o=>half(o,x))));if(far>0){side=unit(across(side,along(p.y)));p.at=p.at.map((v,k)=>v+far*side[k])}}
        // Joints keep their distance from each other.
        let k=0,prev=path[0].at;m.line=[prev];m.y=[path[0].y];
        for(let j=1;j<h.line.length;j++){
          while(k<path.length-2&&distance(path[k+1].at,prev)<step)k++;
          const a=path[k],d=minus(path[k+1].at,a.at),e=minus(a.at,prev),A=dot(d,d)||1,B=dot(d,e),f=(sqrt(max(0,B*B-A*(dot(e,e)-step*step)))-B)/A;
          prev=a.at.map((x,c)=>x+f*d[c]);m.line.push(prev);m.y.push(a.y+f*(path[k+1].y-a.y));
        }
      }
      shares(all,(m,p,y)=>{let d=Infinity;for(let e=-3;e<=3;e++)d=min(d,distance(p,at(y+e)));return d});
      bodies.push(all);
    }
    return bodies;
  }
  // What every loc of a body has of it at each of its joints, for `part`. `off` = how far a joint, at the
  // place y of the common line, lies beside the middle of the body [mm], `most` = the most that it can be of it.
  const shares=(all,off,most=()=>1)=>{
    for(const m of all)m.weight=m.line.map((p,j)=>{const d=off(m,p,m.y[j]),x=j*m.step,r=m.h.radii[j];return x<.5*m.meet?0:min(most(m,j),smooth(1-max(0,d-.3)/max(.5,r))*smooth(1-(x-m.to)/max(1,r)))});
    const wide=(m,y)=>{const q=jointAt(m.y,y);if(!q)return [0,0];const [i,f]=q,at=list=>list[i]+f*(list[i+1]-list[i]);return [at(m.h.radii)**2,at(m.weight)]};
    for(const m of all){
      m.share=[];m.turn=[];
      m.line.forEach((_,j)=>{
        // What of the body belongs to each, and the middle of every share, counted round from the first one.
        const y=m.y[j],part=all.map(o=>{const [a,w]=wide(o,y);return o===m?a:a*w}),sum=part.reduce((a,b)=>a+b,0)||1;
        let from=0,c=0,s=0;const mid=part.map(a=>{const x=2*PI*(from+.5*a)/sum;from+=a;return x});
        all.forEach((o,i)=>{if(part[i]>0){c+=cos(o.angle-mid[i]);s+=sin(o.angle-mid[i])}});
        const i=all.indexOf(m),f=part[i]/sum,x=mid[i]+angleOf(c,s)-m.angle;
        m.share.push(f);m.turn.push(x-2*PI*Math.round(x/(2*PI)));
      });
    }
    for(const m of all){
      const {h,step}=m,n=m.line.length-1,weight=m.weight.map((w,j)=>w*smooth((1-m.share[j])/.15)),wide=weight.map((w,j)=>1+w*(1/sqrt(clip(m.share[j],.01,1))-1)),last=(m.to+1.1*max(...h.radii))/step+1;
      let first=1;while(first<n&&first*step<=m.meet-4*max(h.radii[first-1],h.radii[first]))first++;
      h.line=m.line;h.part={from:m.meet,along:m.y,side:m.side,weight,share:m.share,turn:m.turn,wide,pieces:[first,last<n?Math.ceil(last):n],with:all.filter(x=>x!==m).map(x=>x.h.id)};
    }
  };
  const angleOf=(x,y)=>Math.atan2(y,x);
  // The locs of such bodies hang at rest now, each on its new line. `bodies` = result of `unite`.
  function comeDown(bodies){
    const unit=v=>{const l=1/(sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2])||1);return v.map(x=>x*l)},way=(p,i)=>unit(p[i].map((x,k)=>x-p[i-1][k]));
    // Takes a direction v along by the smallest turn that brings the direction a to the direction b.
    const turned=(v,a,b)=>{
      const c=a[0]*b[0]+a[1]*b[1]+a[2]*b[2],x=a[1]*b[2]-a[2]*b[1],y=a[2]*b[0]-a[0]*b[2],z=a[0]*b[1]-a[1]*b[0],k=c>-.999?(x*v[0]+y*v[1]+z*v[2])/(1+c):0;
      const to=[c*v[0]+y*v[2]-z*v[1]+k*x,c*v[1]+z*v[0]-x*v[2]+k*y,c*v[2]+x*v[1]-y*v[0]+k*z],along=to[0]*b[0]+to[1]*b[1]+to[2]*b[2];
      return unit(to.map((q,j)=>q-along*b[j]));
    };
    for(const all of bodies){
      for(const m of all){
        // The side on which its share lies: from where the loc comes to the body two pieces further on into it,
        // where all its locs run alike, from there with the body, and back.
        const before=m.line,line=m.h.line,n=line.length-1,first=min(n,Math.ceil(m.meet/m.step)),far=min(n,first+2);
        let side=turned(m.side,way(before,first),way(before,first));
        for(let i=first;i<far;i++)side=turned(side,way(before,i),way(before,i+1));
        side=turned(side,way(before,far),way(line,far));
        for(let i=far;i>first;i--)side=turned(side,way(line,i),way(line,i-1));
        m.side=side;m.line=line;m.was=m.weight;
      }
      // Stiff roots can hold the locs apart where they were drawn as one. There they are less of a body.
      shares(all,(m,p,y)=>{
        const middle=[0,0,0];let sum=0;
        for(const o of all){const q=jointAt(o.y,y);if(!q)continue;const [i,f]=q,w=o.area*(o.was[i]+f*(o.was[i+1]-o.was[i]));sum+=w;for(let k=0;k<3;k++)middle[k]+=w*(o.line[i][k]+f*(o.line[i+1][k]-o.line[i][k]))}
        return sum>0?distance(p,middle.map(x=>x/sum)):0;
      },(m,j)=>m.was[j]);
    }
  }
  // Joint before a place of the common line, and how far it lies behind that one [share]; null where the guide is not.
  const jointAt=(along,y)=>{if(!(y>=along[0]&&y<=along[along.length-1]))return null;let i=0;while(i<along.length-2&&along[i+1]<y)i++;return [i,(y-along[i])/(along[i+1]-along[i]||1)]};
  // Springs between the guides of one body, for `links`: at every joint, without a
  // way between them. How stiff a loc is when its halves are pulled apart was never
  // measured: 30 kPa, the softness of a firm bundle of hair, times 2, for two halves
  // whose middles lie half as far apart as the body is wide. [N/mm per mm of length]
  const sideways=.06;
  function bonds(strands) {
    const place=new Map(strands.map((h,i)=>[h.id,i])),out=[];
    strands.forEach((h,a)=>{
      if(!h.part)return;
      const step=h.L/(h.line.length-1),rest=h.rest||h.line;
      for(const id of h.part.with){
        const b=place.get(id),g=strands[b];if(!(b>a)||!g.part)continue;
        const other=g.rest||g.line;
        for(let i=1;i<h.line.length;i++){
          const q=h.part.weight[i]>.5&&jointAt(g.part.along,h.part.along[i]);if(!q||!(g.part.weight[q[0]+1]>.5))continue;
          const [j,u]=q;out.push({a,i,s:1,b,j:j+1,u,stiff:sideways*step,ref:rest[i].map((x,k)=>x-other[j][k]-u*(other[j+1][k]-other[j][k]))});
        }
      }
    });
    return out;
  }

  // Reusable uniform spatial grid. Modulo wrapping can add candidates, but the
  // exact distance test rejects them. Flat linked lists avoid allocation per cell.
  const cells=new Int32Array(32768);
  const hash=(x,y,z)=>(x&31)|((y&31)<<5)|((z&31)<<10);
  function cloud(strands,step=1) {
    const points=[],radius=[],owner=[],index=[],shape=strands[0]?.width?strands[0]:{width:1,depth:1,patch:strands.length===2,patchBoxes:strands[0]?.patchBoxes};
    let maxR=0;
    for(let i=0;i<strands.length;i++){
      const s=strands[i], line=s.line;
      for(let j=0;j<line.length;j++) {
        const rad=s.radii?.[j]??s.r;
        if(j>0 && step>1){
          const lo=line[j-1],hi=line[j];
          points.push([(lo[0]+hi[0])*.5,(lo[1]+hi[1])*.5,(lo[2]+hi[2])*.5]);
          radius.push((rad+(s.radii?.[j-1]??s.r))*.5);
          owner.push(i);index.push(j-.5);
        }
        points.push(line[j]);radius.push(rad);owner.push(i);index.push(j);
        maxR=max(rad,maxR);
      }
    }
    return {points,radius,owner,index,shape,next:new Int32Array(points.length),maxR};
  }
  function contact(c,margin,move,links=null) {
    const {points,radius,owner,index,shape,next,maxR}=c;
    const inv=1/(maxR*2+margin*2+.001);
    cells.fill(-1);
    let maxOverlap=0,maxSkinIntrusion=0,overlapSamples=0;
    for(let i=0;i<points.length;i++){
      const p=points[i],r=radius[i];
      const weight=c.drive?c.drive[owner[i]]:1;
      if(index[i]>0&&weight)maxSkinIntrusion=max(maxSkinIntrusion,support(p,r+margin*weight,shape,move));
      const X=floor(p[0]*inv),Y=floor(p[1]*inv),Z=floor(p[2]*inv);
      for(let z=Z-1;z<=Z+1;z++)for(let y=Y-1;y<=Y+1;y++)for(let x=X-1;x<=X+1;x++){
        for(let j=cells[hash(x,y,z)];j>=0;j=next[j]){
          if(owner[j]===owner[i])continue;
          const q=points[j],dx=p[0]-q[0],dy=p[1]-q[1],dz=p[2]-q[2];
          const load=c.drive?max(weight,c.drive[owner[j]]):1;
          if(!load)continue;
          const need=r+radius[j]+(links?links.gap(c,i,j,2*margin*load):2*margin),dd=dx*dx+dy*dy+dz*dz;
          if(dd>=need*need)continue;
          if(c.drive)c.drive[owner[i]]=c.drive[owner[j]]=load;
          const d=sqrt(dd)||1e-8;
          maxOverlap=max(maxOverlap,need-d);overlapSamples++;
          if(!move)continue;
          const w=(need-d)/d*.39;
          if(index[i]) {p[0]+=w*dx;p[1]+=w*dy;p[2]+=w*dz}
          if(index[j]) {q[0]-=w*dx;q[1]-=w*dy;q[2]-=w*dz}
        }
      }
      const h=hash(X,Y,Z);next[i]=cells[h];cells[h]=i;
    }
    return {maxOverlap,maxSkinIntrusion,overlapSamples};
  }
  // Bidirectional segment projection. The first root has zero inverse mass.
  function lengths(s,repeat) {
    const p=s.line,n=p.length-1,h=s.L/n;
    for(let k=0;k<repeat;k++) {
      for(let j=1;j<=n;j++){
        const i=k&1?n-j+1:j,a=p[i-1],b=p[i];
        const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
        const w=(1-h/(sqrt(x*x+y*y+z*z)||1e-7))*(i===1?1:.5);
        if(i>1){a[0]+=w*x;a[1]+=w*y;a[2]+=w*z}
        b[0]-=w*x;b[1]-=w*y;b[2]-=w*z;
      }
    }
  }
  // Newton projection via a tridiagonal Schur complement. Pinned root has
  // zero inverse mass, so the first diagonal entry is 1 instead of 2.
  let work=new Float64Array(2048);
  function project(s) {
    const p=s.line,n=p.length-1,h=s.L/n;
    if(work.length<(n+1)*6)work=new Float64Array((n+1)*6);
    let ux=0,uy=0,uz=0;
    for(let i=1;i<=n;i++){
      const a=p[i-1],b=p[i],k=i*6;
      let x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
      const l=sqrt(x*x+y*y+z*z)||1e-7;
      x/=l;y/=l;z/=l;
      const u=x*ux+y*uy+z*uz;
      const w=i===1?1:1/max(.9999,2-u*u*work[k-3]);
      work[k]=ux=x;work[k+1]=uy=y;work[k+2]=uz=z;
      work[k+3]=w;work[k+4]=u;work[k+5]=(l-h+u*work[k-1])*w;
    }
    let lambda=0,prev=0;
    for(let i=n;i>=1;i--){
      const k=i*6,b=p[i],a=p[i-1];
      lambda=work[k+5]+lambda*prev*work[k+3];prev=work[k+4];
      for(let d=0;d<3;d++){
        let x=work[k+d]*lambda;
        if(i>1)a[d]+=x;
        b[d]-=x;
      }
    }
  }
  // Only an explicit reciprocal link couples two guides. A crossing in a
  // rendered view supplies no such evidence. Stations follow material
  // distance on both rods, even when the node spacing and radii differ.
  function sharedRoots(strands,settings,forming=false,report=null) {
    if(!strands.some(h=>h.links?.length))return null;
    const byId=new Map(strands.map((h,i)=>[h.id,i])),rods=new Map(),stations=[];
    const reach=max(.5,settings?.mixMm??6);
    const group=new Map(),groups=new Set();
    const spans=new Map(),count=strands.length,drive=forming?new Float64Array(count):null;
    const key=(i,j)=>min(i,j)*count+max(i,j);
    function sample(h,step,x){
      const t=x/step,i=min(h.line.length-2,floor(t)),b=t-i,a=1-b;
      const inv=1/(step*h.r*h.r),u=i?a*inv:0,v=b*inv;
      const rest=h.rest||h.line;
      return {i,p:h.line[i],q:h.line[i+1],a,b,u,v,w:a*u+b*v,
        radius:h.radii?a*h.radii[i]+b*h.radii[i+1]:h.r,
        at:rest[i].map((y,k)=>y*a+rest[i+1][k]*b)};
    }
    for(let i=0;i<count;i++){
      const a=strands[i];
      for(const link of a.links||[]){
        const j=byId.get(link.id);
        if(!(j>i)||spans.has(key(i,j)))continue;
        const b=strands[j],back=b.links?.find(l=>l.id===a.id);
        if(!back)continue;
        const strength=min(1,link.strength,back.strength),ha=a.L/(a.line.length-1),hb=b.L/(b.line.length-1);
        const span=min(link.span,back.span,a.L-ha,b.L-hb);
        const row=report?{a:a.id,b:b.id,stations:0,closestMm:Infinity,effective:0,extentMm:0}:null;
        if(!(span>0)){
          if(row){
            const A=sample(a,ha,0),B=sample(b,hb,0);
            row.closestMm=distance(A.at,B.at)-A.radius-B.radius;
            report.push(row);spans.set(key(i,j),null);
          }
          continue;
        }
        if(!(strength>0||report))continue;
        // Integrate over material distance. Adding a final station must
        // never remap every existing sample when the contact band grows.
        const step=2.5;
        const begin=stations.length,n=max(1,Math.ceil(span/step));
        let peak=0;
        for(let l=1;l<=n;l++){
          const dx=min(step,span-step*(l-1));
          const x=step*(l-1)+dx*.5,A=sample(a,ha,x),B=sample(b,hb,x);
          // Every station is a compliant three-axis shear connection in the
          // head frame. The actual post-contact rest offset prevents a snap
          // when the held pose changes to a live solve. Fixed pores and the
          // two free ends never receive a direct link impulse.
          const ref=A.at.map((v,k)=>v-B.at[k]),tip=1-.62*smooth((x/span-.74)/.26);
          // A requested span is an upper limit. Where obstacles kept the
          // shafts apart, the coupling falls to zero over the reach of
          // loose hair. A candidate crossing can remain mechanically open.
          const gap=Math.hypot(...ref)-A.radius-B.radius;
          const engage=forming?1:smooth((reach-gap)/(.8*reach));
          const weight=strength*smooth(x/max(ha,hb))*tip*engage;
          if(row)row.closestMm=min(row.closestMm,gap);
          if(weight>0){
            peak=max(peak,weight*dx/step);
            if(row){row.stations++;row.effective=peak;row.extentMm=x;row.load=(row.load||0)+weight*dx/max(ha,hb)}
            stations.push({a:i,b:j,A,B,weight:weight*dx/max(ha,hb),ref,old:ref.slice()});
          }
        }
        if(row){report.push(row);spans.set(key(i,j),null);continue}
        if(stations.length===begin)continue;
        // The contact allowance fades continuously with the transmitted
        // load. Preserve the original safety margin at vanishing strength.
        const response=smooth(peak/.60);
        spans.set(key(i,j),{range:span+max(ha,hb),response});
        if(forming){
          drive[i]=max(drive[i],response);drive[j]=max(drive[j],response);
        }
        for(const h of [a,b]){
          if(!rods.has(h))rods.set(h,new Float64Array(h.line.length));
          const influence=rods.get(h),step=h.L/(h.line.length-1);
          for(let n=1;n<influence.length&&n*step<span+12;n++)
            influence[n]=max(influence[n],response*smooth((span+12-n*step)/10));
        }
        // Keep the energy of disconnected groups independent.
        const g=group.get(a)||{hairs:new Set([a]),springs:[]},other=group.get(b);
        if(other&&other!==g){
          for(const h of other.hairs){g.hairs.add(h);group.set(h,g)}
          g.springs.push(...other.springs);
          groups.delete(other);
        }
        g.response=max(response,g.response||0,other?.response||0);
        g.hairs.add(b);group.set(a,g);group.set(b,g);groups.add(g);
        for(let k=begin;k<stations.length;k++)g.springs.push(stations[k]);
      }
    }
    if(!stations.length)return null;
    function gap(c,i,j,normal){
      const a=c.owner[i],b=c.owner[j],joint=spans.get(key(a,b));
      if(joint&&c.index[i]*strands[a].L/(strands[a].line.length-1)<=joint.range&&
        c.index[j]*strands[b].L/(strands[b].line.length-1)<=joint.range)
        return normal-joint.response*max(0,normal-.44);
      return normal;
    }
    function offset(A,B,d){
      return A.a*A.p[d]+A.b*A.q[d]-B.a*B.p[d]-B.b*B.q[d];
    }
    function remember(){
      for(const {A,B,old} of stations)for(let d=0;d<3;d++)old[d]=offset(A,B,d);
    }
    function energy(group){
      let e=0;
      for(const {A,B,weight,ref} of group.springs){
        let squared=0;
        for(let d=0;d<3;d++)squared+=(offset(A,B,d)-ref[d])**2;
        e+=weight*squared/(A.w+B.w);
      }
      return e;
    }
    function apply(rate,damping=0){
      const delta=[0,0,0];
      for(const {A,B,weight,ref,old} of stations){
        for(let d=0;d<3;d++){
          const x=offset(A,B,d);
          delta[d]=forming?x:rate*(x-ref[d])+damping*(x-old[d]);
        }
        const len=sqrt(delta[0]**2+delta[1]**2+delta[2]**2);
        if(len<1e-10)continue;
        const error=forming?max(0,len-A.radius-B.radius-.71)*rate:len;
        const k=weight*min(1.32,error)/(len*(A.w+B.w));
        for(let d=0;d<3;d++){
          const q=delta[d]*k;
          A.p[d]-=A.u*q;A.q[d]-=A.v*q;B.p[d]+=B.u*q;B.q[d]+=B.v*q;
        }
      }
    }
    return {rods,apply,gap,remember,energy,groups,drive,stations};
  }
  // Include proposed pairs that never came within reach. Distances refer
  // to the sampled stations on the final rest guides, in millimetres.
  function jointStats(strands,settings={}) {
    const rows=[];
    sharedRoots(strands,settings,false,rows);
    return rows;
  }
  // Rebalance free arms after the two-loc fixture loses its surrounding
  // support. The original styling already includes ordinary hang. Only
  // additional tension from growth and engaged stations enters
  // here. On the full scalp neighbouring rods still support those arms.
  function settleOverhang(strands,settings){
    if(!settings.freeHang||!strands[0]?.patchBoxes?.length||!(settings.gravity>0))return;
    const rows=jointStats(strands,settings);
    let changed=false;
    for(const h of strands){
      const joint=rows.find(r=>r.stations&&(r.a===h.id||r.b===h.id));
      const gain=h.history?.added||0;
      if(!gain&&!joint)continue;
      changed=true;
      const line=h.line,n=line.length-1,ds=h.L/n;
      const rho=settings.density??130,s=settings.stiffness??.52;
      // Weight per millimetre in newtons, bending rigidity in N mm².
      // Both the effective rigidity and memory length are assumptions.
      const weight=1e-9*PI*h.r*h.r*rho*settings.gravity;
      const B=5.9*(.32+2.25*s*s)*(h.r/4)**4;
      const bend=B/(ds*ds),memory=B/(8*h.r)**2;
      // In a uniformly loaded arm the gravitational moment scales
      // with length squared. Interpolate by the added moment fraction
      // and the fraction of opposing station loads transmitted.
      const transfer=joint?.load?1-exp(-joint.load):0;
      const engaged=1-(1-transfer)*(1-gain/h.L)**2;
      const edge=max(2*h.r,.54*(joint?.extentMm||0));
      const preferred=line.map((p,i)=>i?p.map((v,k)=>(v-line[i-1][k])/ds):[0,0,0]);
      const tangent=preferred.map(t=>t.slice()),target=[0,0,0];
      // Minimize changes in curvature and lay plus gravitational energy
      // for inextensible segments. The free tip has only one neighbour.
      for(let iter=0;iter<128;iter++){
        let residual=0;
        for(let z=1;z<=n;z++){
          const i=iter%2?z:n-z+1,arc=(i-.5)*ds;
          if(arc<=edge)continue;
          const t=tangent[i];
          for(let k=0;k<3;k++){
            const correction=(tangent[i-1][k]-preferred[i-1][k])+
              (i<n?tangent[i+1][k]-preferred[i+1][k]:0);
            target[k]=(memory+(i<n?2:1)*bend)*preferred[i][k]+bend*correction;
          }
          target[2]-=weight*(h.L-arc)*engaged*smooth((arc-edge)/(3*h.r));
          const scale=1/(Math.hypot(...target)||1);
          for(let k=0;k<3;k++){
            const a=target[k]*scale;
            residual=max(residual,abs(a-t[k]));t[k]=a;
          }
        }
        if(residual<1e-8)break;
      }
      for(let i=1;i<=n;i++)for(let k=0;k<3;k++)line[i][k]=line[i-1][k]+ds*tangent[i][k];
    }
    if(changed){
      const solver=dynamics(strands,settings);
      for(let pass=0;pass<4;pass++)solver.resolve();
    }
  }
  // Establish a relaxed proximal contact region once, before recording
  // the rest pose. Limit each approach increment and smooth bending over
  // the neighbouring stations. Contact and fixed segment lengths take
  // precedence if the proposed span cannot be brought together.
  function join(strands,settings={}) {
    const links=sharedRoots(strands,settings,true);
    if(!links)return strands;
    const c=cloud(strands);
    if(settings.freeHang&&!c.shape.patch&&!c.shape.patchBoxes?.length)
      c.shape={width:c.shape.width,depth:c.shape.depth,meshField:true};
    // Only touched guides participate. Initial bends are their own
    // reference, so an unforced bend is never straightened just because
    // a different pair acquired a candidate link.
    const drive=c.drive=links.drive;
    const restBend=strands.map(h=>{
      const line=h.line,v=new Float64Array(line.length),step=h.L/(line.length-1);
      for(let i=1;i<line.length-1;i++){
        let b=0;
        for(let d=0;d<3;d++)b+=(line[i][d]-.5*(line[i-1][d]+line[i+1][d]))**2;
        v[i]=max(.24,sqrt(b)/step);
      }
      return v;
    });
    for(let j=0;j<88;j++){
      const phase=1-smooth((j-59)/14);
      if(phase)links.apply(.47*phase);
      for(let k=0;k<strands.length;k++)if(drive[k]){
        const h=strands[k],influence=links.rods.get(h);
        const line=h.line,step=h.L/(line.length-1);
        for(let u=1;u<line.length-1;u++){
          const i=j%2?u:line.length-1-u;
          const x=line[i][0]-.5*(line[i-1][0]+line[i+1][0]);
          const y=line[i][1]-.5*(line[i-1][1]+line[i+1][1]);
          const z=line[i][2]-.5*(line[i-1][2]+line[i+1][2]);
          const bend=sqrt(x*x+y*y+z*z)/step;
          const w=max(.43*phase*(influence?.[i]||0),.78*smooth((bend-restBend[k][i])/.32));
          if(w){line[i][0]-=w*x;line[i][1]-=w*y;line[i][2]-=w*z}
        }
      }
      contact(c,settings.freeHang?.61:.78,true,links);
      for(let i=0;i<strands.length;i++)if(drive[i]){project(strands[i]);lengths(strands[i],2)}
    }
    for(let i=0;i<strands.length;i++)if(drive[i]){
      const h=strands[i];
      project(h);project(h);reconstruct(h,1);
      if(settings.taperRoot)protectStatic(h);
    }
    // Refine interval contact before the rest pose is sampled. This
    // prevents residual midpoint corrections from launching the pair.
    const solver=dynamics(strands,settings,drive);
    for(let pass=0;pass<4;pass++)solver.resolve();
    return strands;
  }
  function relax(strands,iterations,margin,links=null) {
    const c=cloud(strands);
    for(let j=0;j<iterations;j++){
      if(links)links.apply(.35);
      contact(c,margin*(1-.75*smooth((j/iterations-.6)/.4)),true,links);
      for(let i=0;i<strands.length;i++){project(strands[i]);lengths(strands[i],2)}
    }
    for(const s of strands){
      project(s);project(s);
      // Residual stretch can accumulate along a long, nearly vertical
      // chain. Finish with the same anchored reconstruction as a drag.
      if(s.history?.added>0 && (s.history.attached!=null || s.history.added>2*(19+1.25*s.r+.22*s.history.baseLoose)))reconstruct(s,1);
    }
  }
  // Extend the rest curve from its last tangent. Decay its angle to the
  // downward axis under load. At zero gravity the tangent is retained.
  // The bend distance and packing variation are illustrative, in mm.
  function extension(h,o,step){
    const last=h.line.length-1,a=h.line[last-1],b=h.line[last];
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],rho=Math.hypot(dx,dy);
    const tilt=Math.atan2(rho,-dz),ux=rho?dx/rho:1,uy=rho?dy/rho:0;
    const rand=rng(h.seed^0x6517cead),v=o.variation;
    const phase=PI*rand()*smooth(v/.25),q=PI*rand()*smooth(v/.25);
    const fall=sqrt(o.gravity/9.81)/(21+2*h.r+6*v*rand());
    const wave=.066+.018*v*rand(),bend=o.bend*(.12+.1*v);
    // Average the wave over each segment so coarse sampling cannot
    // amplify small-scale bends on exceptionally long guides.
    const half=wave*step*.5,amp=bend*sin(half)/half;
    return {
      tangent(vec,s){
        const angle=tilt*exp(-fall*s),horizontal=sin(angle);
        const w=amp*smooth(s/25);
        vec[0]=ux*horizontal+w*sin(wave*s+phase);
        vec[1]=uy*horizontal+w*cos(wave*s+q);
        vec[2]=-cos(angle);
      },
      radius(x){
        return h.r*(1+v*(.075*sin(.24*x+phase)+.054*cos(.51*x+q)));
      }
    };
  }
  // Add material at the proximal end. The launch bend follows a finite
  // tangent decay length in mm; this never assigns material to the shaft.
  // Diameter stays in material coordinates measured from the original tip.
  function grow(h,ledger,o){
    if(!ledger)return h;
    const {added,baseLoose,loose,bound}=ledger,baseLength=h.L;
    h.history={...ledger,baseLength};
    h.traits={...h.traits,growth:loose};
    if(!added&&!bound)return h;
    const L=baseLength+added,n0=h.line.length-1;
    // All solver constraints assume equal rest intervals. Coarsen the
    // sampling at the budget limit while preserving the full length.
    const n=min(480,Math.ceil(L/clip(h.r*1.35,3.5,5))),step=L/n;
    const path=[h.p.slice()],radii=[h.radii[0]];
    // Load transferred to a longer shaft shortens the root bend
    // distance. Bending length scales with sqrt(EI/tension). For
    // similar packing, EI scales as r^4 and line mass as r^2.
    // The independent cutout solves its unsupported arms separately.
    const gathered=ledger.natural||0,wear=1-exp(-gathered/max(1,6*h.r));
    const relativeRadius=h.r/max(1,.5*o.diameter);
    const loading=o.patch?1:1+wear*(clip(relativeRadius,.62,1.42)*sqrt(baseLength/L)-1);
    const bendLength=(19+1.25*h.r+.22*baseLoose)*loading/Math.sqrt(Math.max(.01,o.gravity/9.81));
    const onset=ledger.attached==null?2*bendLength:0;
    const recent=min(added,onset)+bendLength*(-Math.expm1(-max(0,added-onset)/bendLength));
    const seam=baseLoose+added,launch=baseLoose+recent;
    const ext=recent<added?extension(h,o,step):null;
    const source=x=>x>launch?x-recent:x*baseLoose/launch;
    const at=x=>{
      const t=clip(x*n0/baseLength,0,n0),j=min(n0-1,floor(t));
      return h.radii[j]+(h.radii[j+1]-h.radii[j])*(t-j);
    };
    for(let i=1;i<=n;i++){
      const x=i*step,mid=source(x-step*.5);
      const u=clip(mid*n0/baseLength-.5,0,n0-1),k=min(n0-2,floor(u)),a=u-k;
      const vec=[0,0,0],p=path[i-1];
      if(ext&&mid>baseLength)ext.tangent(vec,mid-baseLength);
      else for(let q=0;q<3;q++)vec[q]=(1-a)*(h.line[k+1][q]-h.line[k][q])+a*(h.line[k+2][q]-h.line[k+1][q]);
      // Newly incorporated contour can relax the original side sweep.
      // Retain each section's seeded curl, finish and launch direction.
      if(wear>0&&!o.patch&&mid<=baseLength){
        const flex=(1+.62*(h.traits.curl-o.curl)+.5*(o.finish-h.traits.finish));
        const loosen=wear*smooth((x-1.5)/16);
        const swivel=loosen*o.variation*(h.traits.curl-o.curl+h.traits.frizz-o.frizz)*1.45;
        const dx=vec[0],dy=vec[1];
        vec[0]=dx*cos(swivel)-dy*sin(swivel);
        vec[1]=dy*cos(swivel)+dx*sin(swivel);
        vec[2]-=loosen*(o.gravity/9.81)*(.16+.40*(1-loading))*flex;
      }
      const scale=step/(sqrt(vec[0]**2+vec[1]**2+vec[2]**2)||1);
      path.push(p.map((y,q)=>y+vec[q]*scale));
      // A service event moves only the gathering boundary. Previously
      // incorporated material keeps its distance from the tip.
      let radius=x>=seam?at(x-added):min(x*.76,at(baseLoose*min(1,x/loose)));
      if(ext&&x>launch&&x>=loose&&x<seam){
        const blend=smooth(min(x-launch,seam-x)/(2*h.r));
        radius+=blend*(ext.radius(x-added)-radius);
      }
      radii.push(radius);
    }
    h.line=path;h.L=L;h.radii=radii;
    return h;
  }
  // The pin represents a point attachment. Individual root fibres spread
  // across the section before gathering. Reserve 0.10 mm per mm of the
  // first interval for changes of triangle normal near the pin. This slope
  // is a numerical allowance, with no claim of biological calibration.
  const rootSlope=.10;
  function taperRoot(s) {
    const a=s.p,b=s.line[1],n=s.n,h=s.L/(s.line.length-1);
    const rise=((b[0]-a[0])*n[0]+(b[1]-a[1])*n[1]+(b[2]-a[2])*n[2])/Math.hypot(...n);
    // Fit the first cone once, after growth resampling and initial spacing.
    // A very shallow exit keeps at least the original gathering footprint.
    // Protect it by turning the guide instead of collapsing the cross-section.
    s.radii[0]=0;
    s.radii[1]=min(s.radii[1],max(.07*s.r,rise-rootSlope*h));
    protectStatic(s);
  }
  // Linear interpolation clears the pin tangent plane over the whole
  // first interval if its free end clears by its own radius. Project to
  // that cone without changing its material radius, origin or length.
  function protectLaunch(s,h) {
    if(s.radii?.[0]!==0 || !s.n)return false;
    const a=s.line[0],b=s.line[1],n=normalNow(s);
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
    const len=sqrt(n[0]*n[0]+n[1]*n[1]+n[2]*n[2]);
    const rise=(x*n[0]+y*n[1]+z*n[2])/len,limit=min(h,s.radii[1]+rootSlope*h);
    if(rise>=limit-1e-12)return false;
    const tx=x-rise*n[0]/len,ty=y-rise*n[1]/len,tz=z-rise*n[2]/len;
    const t=sqrt(tx*tx+ty*ty+tz*tz);
    const normal=t<1e-8?h:limit;
    const k=sqrt(max(0,h*h-normal*normal))/(t||1);
    b[0]=a[0]+normal*n[0]/len+tx*k;
    b[1]=a[1]+normal*n[1]/len+ty*k;
    b[2]=a[2]+normal*n[2]/len+tz*k;
    return true;
  }
  function reconstruct(s,start) {
    const p=s.line,h=s.L/(p.length-1),n=start<2?normalNow(s).slice():s.n;
    for(let j=start;j<p.length;j++){
      const a=p[j-1],b=p[j],d=distance(a,b);
      for(let k=0;k<3;k++)b[k]=a[k]+(d>1e-9?(b[k]-a[k])*h/d:j>1?a[k]-p[j-2][k]:h*n[k]);
    }
  }
  // A static edit may have no live integrator to reconstruct downstream
  // lengths. Only propagate when the launch actually needed correction.
  function protectStatic(s) {
    if(protectLaunch(s,s.L/(s.line.length-1)))reconstruct(s,2);
  }
  function generate(slots,settings) {
    const o=Object.assign({count:134,stage:3,diameter:8,length:151,growth:9,
      gravity:9.81,seed:2026,variation:.75,part:.35,bend:.5,patch:false,width:1,depth:1},settings);
    o.width=o.width||1;o.depth=o.depth||1;
    // The list of a grown head is complete, also when it was parted anew and has more locs than on day 0.
    const selected=slots.every(s=>s.body)?slots:choose(slots,o.patch?2:clip(Math.round(o.count),24,134));
    const strands=selected.map(s=>grow(preset(s,o),s.history,o));
    // Use the same finite support for initial spacing as for the preset
    // and subsequent motion. Legacy patch requests have no explicit boxes.
    if(o.patch&&o.patchBoxes?.length)for(const h of strands)h.patchBoxes=o.patchBoxes;
    together(strands,selected);
    // Initial inter-guide spacing keeps the small gathering footprint at
    // each pin. Pins are fixed and do not participate in scalp projection.
    relax(strands,55,.91);
    if(o.taperRoot===true)for(const h of strands)taperRoot(h);
    return strands;
  }
  function pull(strands,id,index,target,settings) {
    const s=strands.find(s=>s.id===id);
    if(!s || !Number.isFinite(index) || !Array.isArray(target) || target.length!==3 || !target.every(Number.isFinite) || !(index>0))return strands;
    const links=sharedRoots(strands,settings);
    const pts=s.line,n=pts.length-1,i=clip(Math.round(index),1,n);
    const root=rootNow(s),reach=i*s.L/n,fac=min(1,reach/(distance(root,target)||1));
    const goal=target.map((t,k)=>root[k]+(t-root[k])*fac);
    const shape=s.width?s:{width:1,depth:1,patch:strands.length===2,patchBoxes:s.patchBoxes};
    support(goal,s.radii?.[i]??s.r,shape,true);
    for(let k=0;k<3;k++){
      const d=goal[k]-pts[i][k];
      for(let j=1;j<=n;j++)pts[j][k]+=d*(j<i?smooth(j/i):.82+.18*exp((i-j)*.2));
    }
    for(let iter=0;iter<12;iter++){
      for(let k=0;k<3;k++)pts[i][k]+=(goal[k]-pts[i][k])*.65;
      for(let j=1;j<=n;j++)support(pts[j],(s.radii?.[j]??s.r)+.25,shape,true);
      if(links){
        links.apply(.46);
        for(const h of links.rods.keys())if(h!==s)project(h);
      }
      project(s);lengths(s,4);
    }
    relax(strands,4,.48,links);
    if(settings?.freeHang)dynamics(strands,settings).resolve();
    else if(settings?.taperRoot===true)for(const h of strands)protectStatic(h);
    return strands;
  }
  function metrics(strands) {
    let maxDrift=0,maxLengthError=0,meanDrop=0;
    for(const s of strands){
      const p=s.line;
      maxDrift=max(maxDrift,distance(rootNow(s),p[0]));
      let length=0;
      for(let i=1;i<p.length;i++)length+=distance(p[i],p[i-1]);
      maxLengthError=max(maxLengthError,abs(length/s.L-1));
      meanDrop+=(p[0][2]-p[p.length-1][2])/strands.length;
    }
    const group=cloud(strands,2);
    // A legacy cropped guide can carry just the cut-cell boxes. Never measure
    // it against the missing remainder of the head.
    if(!group.shape.patch&&!group.shape.patchBoxes?.length&&sdf)group.shape={width:group.shape.width,depth:group.shape.depth,meshField:true};
    return {maxDrift,maxLengthError,meanDrop,...contact(group,0,false)};
  }
  // Optional extra solve at the end of a drag. Release the kinematic
  // point constraint while retaining all root pins and the displaced pose.
  function settle(strands,settings={}) {
    relax(strands,30,.72,sharedRoots(strands,settings));
    if(settings.freeHang)dynamics(strands,settings).resolve();
    else if(settings.taperRoot===true)for(const h of strands)protectStatic(h);
    return strands;
  }
  // Moving-frame position-based dynamics. Preserve velocities and previous
  // particle positions in inertial world coordinates. All constraints are
  // solved in the current head frame. Positions use mm and time uses seconds.
  function dynamics(strands,settings={},drive=null) {
    const c=cloud(strands),pts=c.points,N=pts.length,links=sharedRoots(strands,settings);
    if(settings.freeHang&&!c.shape.patch&&!c.shape.patchBoxes?.length)c.shape={width:c.shape.width,depth:c.shape.depth,meshField:true};
    const M=new Float64Array(9),origin=[0,8,53],rest=new Float64Array(3*N);
    const world=new Float64Array(3*N),v=new Float64Array(3*N);
    const rootWeight=new Float64Array(N);
    const curvature=new Float64Array(3*N);
    const start=new Map(), inv=new Float64Array(N);
    let totalVolume=0;
    for(let i=0;i<N;i++) {
      const s=strands[c.owner[i]],j=c.index[i],line=s.rest||s.line,p=line[j];
      if(j===0)start.set(s.id,i);
      const h=s.L/(s.line.length-1),x=h*j;
      // Lump the volume of a cylinder onto equal-mass free vertices.
      const volume=PI*s.r*s.r*h*1e-9;
      if(j){totalVolume+=volume;inv[i]=1/volume}
      // Free-hanging browser model. The first few mm retain direction, the
      // distal rod follows its inertia, contacts and curvature, with no
      // translational spring toward the head. Keep the v2 solver for replay.
      rootWeight[i]=settings.freeHang?1/(1+(x/(6+.95*s.r))**5):1/(1+(x/(18+2.35*s.r))**3);
      for(let k=0;k<3;k++){
        rest[3*i+k]=p[k];
        if(j && j<s.line.length-1)
          curvature[3*i+k]=p[k]-(line[j-1][k]+line[j+1][k])*.5;
      }
    }
    // ---- Roots that move with the scalp ----
    // `rest` and `curvature` describe the resting loc. When the scalp moves the
    // root of a loc, both move with it. Nothing here runs for a scalp at rest.
    let seats=null;
    const glide=new Float64Array(3*N),under=new Float64Array(3*N);
    /** Works out where the resting pose of every loc goes in this step.
     * @returns {boolean} true when any of it moves
     * @equation rest' = origin + shift + M (rest - origin); bend' = bend + w (M bend - bend), w = 1 / (1 + (x / 50 mm)^5) along the loc
     * @source the shape of a loc near its root belongs to the root; 50 mm = (B / weight per mm)^(1/3) of a 7 mm loc with locBend = 2 (assumption)
     * @limits root movements are rigid; beyond about 50 mm the natural bend of a loc keeps its direction in the head
     */
    function aim(){
      if(!skin&&!seats)return false;
      if(!seats){
        if(!strands.some(h=>skin.rootOf(h.id)))return false;
        seats={rest:rest.slice(),bend:curvature.slice(),from:rest.slice(),to:rest.slice(),bent:curvature.slice(),bends:curvature.slice()};
      }
      seats.from.set(rest);seats.bent.set(curvature);
      seats.to.set(seats.rest);seats.bends.set(seats.bend);
      for(const h of strands){
        const at=skin?.rootOf(h.id);
        if(!at)continue;
        const first=start.get(h.id),step=h.L/(h.line.length-1),{origin:o,shift:d,matrix:m}=at;
        for(let j=0;j<h.line.length;j++){
          const a=3*(first+j),x=seats.rest[a]-o[0],y=seats.rest[a+1]-o[1],z=seats.rest[a+2]-o[2];
          const p=seats.bend[a],q=seats.bend[a+1],r=seats.bend[a+2],w=1/(1+(j*step/50)**5);
          for(let k=0;k<3;k++){
            seats.to[a+k]=o[k]+d[k]+m[3*k]*x+m[3*k+1]*y+m[3*k+2]*z;
            seats.bends[a+k]+=w*(m[3*k]*p+m[3*k+1]*q+m[3*k+2]*r-seats.bend[a+k]);
          }
        }
      }
      for(let a=0;a<3*N;a++)if(abs(seats.to[a]-seats.from[a])>1e-9||abs(seats.bends[a]-seats.bent[a])>1e-9)return true;
      return false;
    }
    /** Sets the resting pose to a time within the step.
     * @param {number} part - 0 at the start of the step, 1 at its end [share]
     * @returns {undefined} changes rest and curvature
     * @equation straight lines
     * @source calculus
     * @limits none
     */
    function seat(part){
      if(part===1){rest.set(seats.to);curvature.set(seats.bends);return}
      for(let a=0;a<3*N;a++){
        rest[a]=seats.from[a]+part*(seats.to[a]-seats.from[a]);
        curvature[a]=seats.bent[a]+part*(seats.bends[a]-seats.bent[a]);
      }
    }
    /** How far the skin under every point of a loc has moved since the last step.
     * @returns {undefined} fills glide, 0 for points that do not touch the skin
     * @equation D now - D before at the same point
     * @source friction acts between a loc and the skin that it lies on, so skin that moves takes the loc along
     * @limits points up to 1 mm above the skin count as touching; a point that comes near the skin starts to follow it one step later
     */
    function follow(){
      const most=skin?.most??0; // not a limit: without a scalp nothing moves
      for(let i=0;i<N;i++){
        const a=3*i;
        glide[a]=glide[a+1]=glide[a+2]=0;
        if(!c.index[i]||!skin||!inReach(pts[i],c.radius[i]+1,c.shape,most)){under[a]=NaN;continue}
        skin.lift(pts[i],lifted);
        const [x,y,z]=lifted;
        if(under[a]===under[a]&&support(pts[i],c.radius[i]+1,c.shape,false)>0){glide[a]=x-under[a];glide[a+1]=y-under[a+1];glide[a+2]=z-under[a+2]}
        under[a]=x;under[a+1]=y;under[a+2]=z;
      }
    }
    // Position projections can inject kinetic energy into a long chain
    // through its bent, coupled base. During unforced release with fixed
    // pins, cap the kinetic energy by the preceding damped kinetic energy
    // plus work from gravity, local bending and joint elasticity. The
    // common density factor and 1/2 cancel in this comparison.
    function energy(group,g,ratio,rate){
      let kinetic=0,potential=3*rate*links.energy(group);
      for(const h of group.hairs){
        const first=start.get(h.id),n=h.line.length;
        const mass=h.r*h.r*h.L/(n-1);
        for(let j=1;j<n;j++){
          const i=first+j,a=i*3;
          const p=pts[i],z=M[6]*p[0]+M[7]*(p[1]-8)+M[8]*(p[2]-53);
          let speed=0,root=0,bend=0;
          for(let k=0;k<3;k++){
            speed+=v[a+k]*v[a+k];
            root+=(p[k]-rest[a+k])**2;
            if(j<n-1)bend+=(p[k]-(pts[i-1][k]+pts[i+1][k])*.5-curvature[a+k])**2;
          }
          kinetic+=mass*speed;
          potential+=mass*(2*g*z+ratio*(21500*rootWeight[i]*root+3*88000*bend));
        }
      }
      return {kinetic,potential};
    }
    const pairs=[],near=[];
    const last=new Float64Array(3*N),diag=new Float64Array(N),pressure=new Float64Array(N);
    function remember(part=0){
      pressure.fill(0);
      for(let i=0,k=0;i<N;i++,k+=3)for(let u=0;u<3;u++)last[k+u]=pts[i][u];
      if(part)for(let k=0;k<3*N;k++)last[k]+=part*glide[k];
    }
    // Tangential position impulse capped by the applied normal correction.
    // All displacements here are in the current co-moving head frame.
    function friction(i,j,nx,ny,nz,limit){
      const p=pts[i],q=j<0?null:pts[j],wi=inv[i],wj=q?inv[j]:0;
      let x=p[0]-last[i*3],y=p[1]-last[i*3+1],z=p[2]-last[i*3+2];
      if(q){x-=q[0]-last[j*3];y-=q[1]-last[j*3+1];z-=q[2]-last[j*3+2]}
      const d=x*nx+y*ny+z*nz;
      x-=nx*d;y-=ny*d;z-=nz*d;
      const a=min(1,limit/(sqrt(x*x+y*y+z*z)||1))/(wi+wj||1);
      if(wi){p[0]-=wi*a*x;p[1]-=wi*a*y;p[2]-=wi*a*z}
      if(wj){q[0]+=wj*a*x;q[1]+=wj*a*y;q[2]+=wj*a*z}
    }
    // Implicit derivative damping on each material chain. The pinned end
    // follows the head, the free end has no neighbouring sample beyond it.
    function dissipate(dt,damping){
      for(const s of strands){
        const root=start.get(s.id),end=root+s.line.length-1,h=s.L/(end-root);
        const alpha=dt*(600+2800*damping)/(h*h);
        diag[root]=0;
        for(let i=root+1;i<=end;i++){
          const a=diag[i]=1/(1+(i===end?1:2)*alpha-alpha*alpha*diag[i-1]);
          for(let k=3*i;k<3*i+3;k++)v[k]=a*(v[k]+alpha*v[k-3]);
        }
        for(let i=end-1;i>root;i--)for(let k=3*i;k<3*i+3;k++)v[k]+=alpha*diag[i]*v[k+3];
      }
    }
    // Keep a conservative neighbour list over the micro-iterations of one
    // step. Rebuild once at the predicted pose, then only revisit candidates.
    function collisions(margin,refresh,mu=0) {
      if(refresh){
        pairs.length=near.length=0;
        const {radius,owner,index,shape,next,maxR}=c;
        const band=2.25;
        const scale=1/(2*(maxR+margin)+band+.001);
        cells.fill(-1);
        for(let i=0;i<N;i++){
          const p=pts[i],r=radius[i];
          if(index[i]&&support(p,r+margin+band,shape,false,i)>0)near.push(i);
          const X=floor(p[0]*scale),Y=floor(p[1]*scale),Z=floor(p[2]*scale);
          for(let z=Z-1;z<=Z+1;z++)for(let y=Y-1;y<=Y+1;y++)for(let x=X-1;x<=X+1;x++){
            for(let j=cells[hash(x,y,z)];j>=0;j=next[j]){
              if(owner[j]===owner[i])continue;
              const q=pts[j],dx=p[0]-q[0],dy=p[1]-q[1],dz=p[2]-q[2];
              const need=r+radius[j]+2*margin+band;
              if(dx*dx+dy*dy+dz*dz<need*need)pairs.push(j,i);
            }
          }
          const h=hash(X,Y,Z);next[i]=cells[h];cells[h]=i;
        }
      }
      for(let k=0;k<near.length;k++){
        const i=near[k],p=pts[i],x=p[0],y=p[1],z=p[2];
        if(drive&&!drive[c.owner[i]])continue;
        const depth=support(p,c.radius[i]+margin*(drive?drive[c.owner[i]]:1),c.shape,true,i);
        if(mu&&depth>0)pressure[i]+=depth;
        if(mu&&depth>0)friction(i,-1,(p[0]-x)/depth,(p[1]-y)/depth,(p[2]-z)/depth,mu*depth);
      }
      for(let k=0;k<pairs.length;k+=2){
        const i=pairs[k],j=pairs[k+1];
        const p=pts[i],q=pts[j],dx=p[0]-q[0],dy=p[1]-q[1],dz=p[2]-q[2];
        const load=drive?max(drive[c.owner[i]],drive[c.owner[j]]):1;
        if(!load)continue;
        const need=c.radius[i]+c.radius[j]+(links?links.gap(c,i,j,2*margin*load):2*margin*load),dd=dx*dx+dy*dy+dz*dz;
        if(dd>=need*need)continue;
        if(drive)drive[c.owner[i]]=drive[c.owner[j]]=load;
        const d=sqrt(dd)||1e-7;
        const wi=inv[i],wj=inv[j],a=.78*(need-d)/(d*(wi+wj||1));
        if(wi) {p[0]+=a*wi*dx;p[1]+=a*wi*dy;p[2]+=a*wi*dz}
        if(wj) {q[0]-=a*wj*dx;q[1]-=a*wj*dy;q[2]-=a*wj*dz}
        if(mu){pressure[i]+=a*wi*d;pressure[j]+=a*wj*d}
        if(mu)friction(i,j,dx/d,dy/d,dz/d,mu*.78*(need-d));
      }
    }
    function pose(position,quaternion) {
      let [x,y,z,w]=quaternion;
      const l=sqrt(x*x+y*y+z*z+w*w)||1;
      x/=l;y/=l;z/=l;w/=l;
      M[0]=1-2*(y*y+z*z);M[1]=2*(x*y-z*w);M[2]=2*(x*z+y*w);
      M[3]=2*(x*y+z*w);M[4]=1-2*(x*x+z*z);M[5]=2*(y*z-x*w);
      M[6]=2*(x*z-y*w);M[7]=2*(y*z+x*w);M[8]=1-2*(x*x+y*y);
      origin[0]=position[0];origin[1]=position[1]+8;origin[2]=position[2]+53;
    }
    function commit(dt) {
      for(let i=0,k=0;i<N;i++,k+=3){
        const p=pts[i],x=p[0],y=p[1]-8,z=p[2]-53;
        const a=origin[0]+M[0]*x+M[1]*y+M[2]*z;
        const b=origin[1]+M[3]*x+M[4]*y+M[5]*z;
        const e=origin[2]+M[6]*x+M[7]*y+M[8]*z;
        if(dt && (c.index[i]||settings.freeHang)){
          const u=a-world[k],q=b-world[k+1],r=e-world[k+2];
          const rate=min(1/dt,2250/(sqrt(u*u+q*q+r*r)||1));
          v[k]=u*rate;v[k+1]=q*rate;v[k+2]=r*rate;
        }
        world[k]=a;world[k+1]=b;world[k+2]=e;
      }
    }
    function enforceLengths(skin,rods=strands) {
      // Follow each rod from the anchored end and keep segment lengths exact.
      for(const s of rods) {
        const load=drive?drive[c.owner[start.get(s.id)]]:1;
        if(!load)continue;
        const nodes=s.line,h=s.L/(nodes.length-1),first=start.get(s.id);
        for(let j=1;j<nodes.length;j++) {
          const a=nodes[j-1],p=nodes[j];
          for(let q=0;q<(skin?3:1);q++) {
            const d=distance(a,p);
            if(d<1e-8) {
              const base=(first+j)*3;
              for(let k=0;k<3;k++)p[k]=a[k]+rest[base+k]-rest[base+k-3];
            }
            const scale=h/(d<1e-8?(distance(a,p)||1):d);
            for(let k=0;k<3;k++)p[k]=a[k]+(p[k]-a[k])*scale;
            if(!skin || q===2 || !support(p,(s.radii?.[j]??s.r)+.15*load,c.shape,true,first+j))break;
          }
          if(j===1&&skin&&settings.taperRoot===true)protectLaunch(s,h);
        }
      }
    }
    // A segment can cross a cut edge or a strongly curved area even if both
    // sampled ends clear. Move its midpoint outward, then restore length by
    // pivoting about the proximal endpoint. Preserve all root constraints.
    const mid=[0,0,0];
    function shellPass(rods=strands) {
      for(const s of rods) {
        const load=drive?drive[c.owner[start.get(s.id)]]:1;
        if(!load)continue;
        const line=s.line,h=s.L/(line.length-1),first=start.get(s.id);
        let active=false;
        for(let j=1;j<line.length;j++) {
          const a=line[j-1],b=line[j],r=s.radii?.[j]??s.r;
          const rad=(r+(s.radii?.[j-1]??s.r))*.5;
          for(let k=0;k<5;k++){
            if(active) {
              const ratio=h/(distance(a,b)||1);
              for(let l=0;l<3;l++)b[l]=a[l]+(b[l]-a[l])*ratio;
              if(k===4)break;
              if(support(b,r+.09*load,c.shape,true,first+j))continue;
            }
            for(let l=0;l<3;l++)mid[l]=(a[l]+b[l])*.5;
            if(!support(mid,rad+.025*load,c.shape,true,N+first+j))break;
            for(let l=0;l<3;l++)b[l]=2*mid[l]-a[l];
            active=true;
          }
          if(j===1&&settings.taperRoot===true&&protectLaunch(s,h))active=true;
        }
      }
    }
    // Endpoint-only constraints can miss oblique crossings. Refine with the
    // two adjacent interval midpoints, without rebuilding the spatial grid.
    function refine() {
      const touched=new Set();
      for(let k=0;k<pairs.length;k+=2){
        const i=pairs[k],j=pairs[k+1],p=pts[i],q=pts[j];
        const load=drive?max(drive[c.owner[i]],drive[c.owner[j]]):1;
        if(!load)continue;
        const rr=c.radius[i]+c.radius[j];
        if(distance(p,q)>rr+1.95)continue;
        const ia=c.index[i]?i-1:i,ja=c.index[j]?j-1:j;
        for(let mode=0;mode<4;mode++){
          const a=mode&1?ia:i,b=mode&2?ja:j;
          const dx=(p[0]+pts[a][0]-q[0]-pts[b][0])*.5;
          const dy=(p[1]+pts[a][1]-q[1]-pts[b][1])*.5;
          const dz=(p[2]+pts[a][2]-q[2]-pts[b][2])*.5;
          const need=.5*(rr+c.radius[a]+c.radius[b])+.28*load;
          const dd=dx*dx+dy*dy+dz*dz;
          if(dd>=need*need)continue;
          if(drive)drive[c.owner[i]]=drive[c.owner[j]]=load;
          const d=sqrt(dd)||1e-7,w=(need-d)/d*.93/(inv[i]+inv[j]||1);
          for(let side=0;side<2;side++){
            const h=side?j:i;
            if(!inv[h])continue;
            const center=(h+(side?b:a))*.5;
            const val=(side?-1:1)*inv[h]*w;
            touched.add(c.owner[h]);
            for(let n=h-4;n<=h+3;n++){
              if(c.owner[n]!==c.owner[h]||!inv[n])continue;
              const coeff=val*max(0,1.05-.22*abs(n-center));
              pts[n][0]+=coeff*dx;pts[n][1]+=coeff*dy;pts[n][2]+=coeff*dz;
            }
          }
        }
      }
      if(!touched.size)return false;
      const rods=Array.from(touched,k=>strands[k]);
      for(const s of rods)project(s);
      enforceLengths(true,rods);
      shellPass(rods);
      return true;
    }
    const zero=[0,0,0],identity=[0,0,0,1];
    function reset(position=zero,quaternion=identity,restore=false) {
      pose(position,quaternion);
      oldX.splice(0,3,...position);oldQ.splice(0,4,...quaternion);v.fill(0);
      if(restore)for(const h of strands)if(h.velocity)v.set(h.velocity,3*start.get(h.id));
      commit(0);
    }
    // The last emitted velocity is in world mm/s. Rest lines stay in the head frame.
    function checkpoint(){
      for(const h of strands){
        const base=3*start.get(h.id);
        h.velocity=Array.from(v.subarray(base,base+3*h.line.length));
      }
    }
    function resolve(){
      shellPass();
      // A length projection may form new neighbours beyond the original prediction.
      for(let outer=0;outer<4;outer++){
        collisions(.22,true);
        enforceLengths(true);
        shellPass();
        for(let pass=0;pass<5;pass++)if(!refine())break;
      }
    }
    const oldX=zero.slice(), oldQ=identity.slice()
    // One place for every joint and one for the middle of the piece before it.
    const jotted=skin?{at:new Float64Array(6*N),by:new Float64Array(6*N),known:new Uint8Array(2*N),from:new Float64Array(6*N),free:new Float64Array(2*N)}:null;
    function step(dt,position=zero,quaternion=identity,grab=null){
      if(!Number.isFinite(dt)||dt<=0)return strands;
      notes=jotted;jotted?.known.fill(0);jotted?.free.fill(0);
      try{return steps(dt,position,quaternion,grab)}finally{notes=null}
    }
    function steps(dt,position,quaternion,grab){
      dt=clip(dt,1/240,1/45);
      const moving=aim()
      if(skin||seats)follow()
      if(!settings.freeHang){
        if(moving)seat(1)
        return substep(dt,position,quaternion,grab,moving,1)
      }
      const count=Math.ceil(dt*180-1e-9),t=dt/count,pp=zero.slice(),qq=identity.slice()
      const sign=oldQ.reduce((r,x,i)=>r+x*quaternion[i],0)<0?-1:1
      for(let i=1;i<=count;i++){
        for(let k=0;k<3;k++)pp[k]=oldX[k]+i/count*(position[k]-oldX[k])
        for(let k=0;k<4;k++)qq[k]=oldQ[k]+i/count*(quaternion[k]*sign-oldQ[k])
        if(moving)seat(i/count)
        substep(t,i===count?position:pp,i===count?quaternion:qq,grab,moving,seats?1/count:0)
      }
      oldX.splice(0,3,...position);oldQ.splice(0,4,...quaternion)
      return strands
    }
    function substep(dt,position,quaternion,grab,moving=false,share=0) {
      if(!Number.isFinite(dt) || dt<=0)return strands;
      dt=clip(dt,1/900,1/45);
      pose(position,quaternion);
      const stiffness=clip(settings.stiffness??.52,0,1);
      const damping=clip(settings.damping??.4,0,1);
      const density=clip(settings.density??130,40,300);
      const g=(settings.gravity??9.81)*1000,dt2=dt*dt;
      const drag=exp(-(settings.freeHang?1.7+15*damping:1.65+13*damping)*dt);
      const stiffnessRatio=130/density*(.32+2.25*stiffness*stiffness);
      if(settings.freeHang)remember(share);
      if(links)links.remember();
      const linkRate=links?1000*130/density:0;
      const free=links&&settings.freeHang&&!moving&&oldX.every((x,k)=>x===position[k])&&oldQ.every((x,k)=>x===quaternion[k]);
      if(free)for(const group of links.groups){
        group.prior=grab&&[...group.hairs].some(h=>h.id===grab.id)?null:energy(group,g,stiffnessRatio,linkRate);
      }
      // Inertial prediction in world space, transformed back into the new
      // local frame. Absolute root positions always follow the prescribed head.
      for(let i=0,k=0;i<N;i++,k+=3) {
        const p=pts[i];
        if(!c.index[i]){
          p[0]=rest[k];p[1]=rest[k+1];p[2]=rest[k+2];
          continue;
        }
        const x=world[k]+v[k]*drag*dt-origin[0];
        const y=world[k+1]+v[k+1]*drag*dt-origin[1];
        const z=world[k+2]+v[k+2]*drag*dt-g*dt2-origin[2];
        const dx=M[0]*x+M[3]*y+M[6]*z-p[0];
        const dy=M[1]*x+M[4]*y+M[7]*z+8-p[1];
        const dz=M[2]*x+M[5]*y+M[8]*z+53-p[2];
        const w=min(1,6/(sqrt(dx*dx+dy*dy+dz*dz)||1));
        // Implicit shape memory, concentrated near the scalp. Distal samples
        // can swing. The prescribed root launch can flex under acceleration.
        const kdt2=dt2*stiffnessRatio*(settings.freeHang?21500*rootWeight[i]:115+37000*rootWeight[i]);
        const relax=1/(1+kdt2);
        p[0]+=(dx*w+(rest[k]-p[0])*kdt2)*relax;
        p[1]+=(dy*w+(rest[k+1]-p[1])*kdt2)*relax;
        p[2]+=(dz*w+(rest[k+2]-p[2])*kdt2)*relax;
      }
      for(const s of strands)project(s);
      enforceLengths(false);
      let grabbed=-1,goal,ropes=null;
      if(grab && start.has(grab.id) && Number.isFinite(grab.index) && grab.index>0 && grab.target?.length===3 && grab.target.every(Number.isFinite)) {
        const base=start.get(grab.id),s=strands[c.owner[base]];
        const j=clip(Math.round(grab.index),1,s.line.length-1);
        grabbed=base+j;
        const reach=j*s.L/(s.line.length-1),root=seats?Array.from(rest.subarray(3*base,3*base+3)):s.p;
        // Hairs between the hand and the loc: they only pull, and only when they are tight.
        ropes=grab.ropes??null;
        const more=ropes?max(...ropes.map(x=>x.within+Math.hypot(...x.arm))):0;
        const scale=min(1,(reach+more)/(distance(root,grab.target)||1));
        goal=root.map((a,k)=>a+(grab.target[k]-a)*scale);
        if(!ropes)support(goal,c.radius[grabbed]+.25,c.shape,true);
      }
      const linkStep=1-exp(-linkRate*dt2),linkDamp=1-exp(-2*sqrt(linkRate/3)*dt);
      const bend=dt2*stiffnessRatio*(settings.freeHang?88000:14000),relax=bend/(1+1.5*bend);
      for(let pass=0;pass<3;pass++){
        // Second-difference bend constraint, relaxed toward stored curvature.
        for(let j=1;j<N-1;j++) {
          const i=(pass&1)?N-1-j:j;
          if(!c.index[i] || !c.index[i+1])continue;
          const a=pts[i-1],p=pts[i],b=pts[i+1],free=c.index[i]>1;
          for(let k=0;k<3;k++) {
            const corr=relax*(p[k]-(a[k]+b[k])*.5-curvature[i*3+k]);
            p[k]-=corr;
            if(free)a[k]+=.5*corr;
            b[k]+=.5*corr;
          }
        }
        if(ropes)for(const {arm,within} of ropes){
          const p=pts[grabbed],way=goal.map((x,k)=>x-p[k]-arm[k]),far=Math.hypot(...way);
          if(far<=within)continue;
          for(let k=0;k<3;k++){
            const step=way[k]*(1-within/far);
            for(let u=-4;u<=4;u++){
              const a=grabbed+u;
              if(c.owner[a]===c.owner[grabbed]&&inv[a])pts[a][k]+=step*exp(-.17*u*u);
            }
          }
        }
        else if(grabbed>=0){
          const p=pts[grabbed],d=distance(p,goal);
          // Compliant manipulation. Limit the force as the pointer gets ahead,
          // and dissipate the local grip velocity using a spring dashpot.
          const w=settings.freeHang?min(1250*dt2,11700*dt2/(d||1)):min(.74,4/(d||1));
          const viscous=settings.freeHang?1-exp(-2*sqrt(3750)*dt/3):0;
          for(let k=0;k<3;k++){
            const step=(goal[k]-p[k])*w-viscous*(p[k]-last[grabbed*3+k]);
            if(settings.freeHang)for(let u=-4;u<=4;u++){
              const a=grabbed+u;
              if(c.owner[a]===c.owner[grabbed]&&inv[a])pts[a][k]+=step*exp(-.17*u*u);
            }
            else p[k]+=step;
          }
        }
        if(links)links.apply(linkStep,linkDamp);
        collisions(settings.freeHang?.55:.76,pass===0,settings.freeHang?.34:0);
        for(let j=0;j<strands.length;j++)project(strands[j]);
      }
      for(let j=0;j<strands.length;j++)project(strands[j]);
      collisions(settings.freeHang?.5:.62,false);
      enforceLengths(true);
      // Exact forward length reconstruction can reintroduce a contact.
      // Revisit the active rod pairs. Spread each correction over nearby
      // nodes, then reproject only rods that were touched.
      for(let pass=0;pass<(settings.freeHang?2:4);pass++){
        const touched=new Set();
        for(let k=0;k<pairs.length;k+=2){
          const i=pairs[k],j=pairs[k+1],p=pts[i],q=pts[j];
          const dx=p[0]-q[0],dy=p[1]-q[1],dz=p[2]-q[2];
          const dd=dx*dx+dy*dy+dz*dz,need=c.radius[i]+c.radius[j]+(links?links.gap(c,i,j,.94):.94);
          if(dd>=need*need) continue;
          const d=sqrt(dd)||1e-7,a=(need-d)/d*.72/(inv[i]+inv[j]||1);
          for(let u=0;u<2;u++){
            const h=u?j:i;
            if(!inv[h])continue;
            touched.add(c.owner[h]);
            for(let l=-2;l<=2;l++){
              let v=h+l;
              if(c.owner[v]!==c.owner[h]||!inv[v])continue;
              const w=(u?-1:1)*inv[h]*a*[.2,.61,1,.61,.2][l+2],t=pts[v];
              t[0]+=w*dx;t[1]+=w*dy;t[2]+=w*dz;
            }
          }
        }
        if(!touched.size)break;
        for(let k of touched)project(strands[k]);
        enforceLengths(true,Array.from(touched,k=>strands[k]));
      }
      if(settings.freeHang)resolve();
      if(settings.freeHang){
        // Distributed dry friction. Limit the translation that a local
        // contact group can arrest by its normal correction budget. Test
        // displacements relative to the head so a moving support can carry
        // resting contacts. Do not arrest external pulls or unresolved contact.
        for(const h of strands){
          let b=start.get(h.id),n=h.line.length,load=0,amount=0,peak=0;
          if(grabbed>=b&&grabbed<b+n)continue;
          for(let i=b+1;i<b+n;i++){
            const p=pts[i],x=p[0]-last[3*i],y=p[1]-last[3*i+1],z=p[2]-last[3*i+2],d=x*x+y*y+z*z;
            amount+=sqrt(d);load+=pressure[i];peak=max(peak,d);
          }
          if(!load||!amount)continue;
          const f=min(1,.135*load/amount,.008/(sqrt(peak)||1));
          for(let i=b+1;i<b+n;i++)for(let k=0;k<3;k++)pts[i][k]+=(last[3*i+k]-pts[i][k])*f;
          if(f<1){project(h);enforceLengths(true,[h])}
        }
      }
      commit(dt);
      if(settings.freeHang)dissipate(dt,damping);
      if(free)for(const group of links.groups){
        if(!group.prior)continue;
        const prior=group.prior,now=energy(group,g,stiffnessRatio,linkRate);
        const allowed=max(0,prior.kinetic*drag**2+prior.potential-now.potential);
        if(now.kinetic>allowed){
          const f=1-group.response*(1-sqrt(allowed/now.kinetic));
          for(const h of group.hairs){
            const base=3*start.get(h.id);
            for(let k=3;k<3*h.line.length;k++)v[base+k]*=f;
          }
        }
      }
      return strands;
    }
    // A case can start with a scalp that is already pulled.
    if(aim())seat(1);
    if(skin)follow();
    glide.fill(0);
    reset();
    return {step,reset,checkpoint,resolve,get massKg(){return totalVolume*clip(settings.density??130,40,300)}};
  }
  /** Lets the lower part of every loc go along when the scalp of a paused case has moved.
   * @param {object[]} strands - guides now, changed in place [mm]
   * @param {Map} before - for every loc whose root had moved before: its {origin, shift, matrix} [mm, none]
   * @returns {number} number of locs that went along [none]
   * @equation p' = p + w (B A^-1 p - p), A and B = movement of the root before and now, w = 1 / (1 + (x / (6 + 0.95 r))^5), the weight of the root in `dynamics`
   * @source the same law as the moving case, so both give one shape
   * @limits bending stiffness and gravity act only in what is done next with the pose
   */
  function followRoots(strands,before){
    const still={origin:[0,0,0],shift:[0,0,0],matrix:[1,0,0,0,1,0,0,0,1]};
    let count=0;
    for(const s of strands){
      const a=before.get(s.id)??still,b=skin?.rootOf(s.id)??still;
      if(a===b)continue;
      const now=b===still?a.origin:b.origin,A=a.matrix,B=b.matrix,line=s.line,h=s.L/(line.length-1),old=a===still?now:a.origin;
      let most=0;
      for(let j=0;j<line.length;j++){
        const p=line[j],w=1/(1+(j*h/(6+.95*s.r))**5);
        // Back to the resting loc, then on to where its root is now.
        const x=p[0]-old[0]-a.shift[0],y=p[1]-old[1]-a.shift[1],z=p[2]-old[2]-a.shift[2];
        const u=A[0]*x+A[3]*y+A[6]*z+old[0]-now[0],v=A[1]*x+A[4]*y+A[7]*z+old[1]-now[1],t=A[2]*x+A[5]*y+A[8]*z+old[2]-now[2];
        for(let k=0;k<3;k++){
          const d=w*(now[k]+b.shift[k]+B[3*k]*u+B[3*k+1]*v+B[3*k+2]*t-p[k]);
          p[k]+=d;most=max(most,abs(d));
        }
      }
      if(most<1e-9)continue;
      count++;
      const shape=s.width?s:{width:1,depth:1,patch:strands.length===2,patchBoxes:s.patchBoxes};
      for(let iter=0;iter<4;iter++){
        for(let j=1;j<line.length;j++)support(line[j],(s.radii?.[j]??s.r)+.1,shape,true);
        project(s);lengths(s,4);
      }
      protectStatic(s);
    }
    return count;
  }
  /** The head as something that falls on it meets it.
   * @param {object[]} strands - guides on show: width, depth, patch, patchBoxes [ratio, none, rad]
   * @returns {object} shape for `support`: the drawn pieces of scalp in a crop, otherwise the scanned head
   * @equation none, bookkeeping
   * @source `dynamics`, which sees the head the same way
   * @limits a head without a scan is met as its smooth shell
   */
  function wholeHead(strands){
    const first=strands[0],{width=1,depth=1,patch=false,patchBoxes}=first??{};
    return patch||patchBoxes?.length?first:{width,depth,meshField:true};
  }
  /** Skin contact for a solver that asks very often, such as the rods in lab/scalp/rods.js.
   * @param {object[]} strands - guides on show: width, depth, patch, patchBoxes [ratio, none, rad]
   * @param {(object|null)} scalp - the living scalp, or null [none]
   * @param {number} count - how many places ask, each with its own number [none]
   * @param {(object[]|null)} deep - for a crop: {thick, galea, loose} of every piece, see `blocksOf` in lab/scalp/regions.js. The pieces are then blocks with sides and an underside, as they are drawn. null for a shell of 2.5 mm [mm]
   * @returns {object} {run(work): while it works the scalp is at hand; touch(p, r, i): moves p out of the skin and tells how deep it was; rest(p, r): depth on the resting head; gap(p): distance from the resting head, see `restingGap`, or 0 for a crop, which can't tell} [mm]
   * @equation see `support`
   * @source this file
   * @limits movements of the skin that were noted for a place count until it has moved by 0.15 mm, see `liftAt`; the notes are thrown away before every run. The sides of a block run towards the middle of the head, the drawn ones along the direction out of the skin: in the pair of the crown they lie 0.1 mm apart on average, 1.4 mm at most
   */
  function ground(strands,scalp,count,deep=null){
    const head=wholeHead(strands),shape=deep&&head.patchBoxes?.length?{width:head.width,depth:head.depth,patch:true,patchBoxes:head.patchBoxes,deep}:head;
    const book=scalp?{at:new Float64Array(3*count),by:new Float64Array(3*count),known:new Uint8Array(count),from:new Float64Array(3*count),free:new Float64Array(count)}:null;
    return {
      run:work=>withSkin(scalp,()=>{
        const before=notes;
        notes=book;book?.known.fill(0);book?.free.fill(0);
        try{return work()}finally{notes=before}
      }),
      touch:(p,r,i)=>support(p,r,shape,true,i),
      rest:(p,r)=>headSupport(p,r,shape,false),
      gap:p=>shape.meshField&&!shape.patch&&sdf?restingGap(p,shape):0
    };
  }
  /** Ties between locs that have grown into each other, for lab/scalp/rods.js.
   * @param {object[]} strands - guides on show: id, line, rest, r, links [mm]
   * @param {object} settings - settings of the case: mixMm, density [mm, kg/m3]
   * @returns {object[]} {a, i, s, b, j, u, stiff, ref}: piece i of loc a at the share s, piece j of loc b at the share u, spring between them, way from b to a at rest [none, none, share, none, none, share, N/mm, mm]
   * @equation stiffness = weight x 1000 x 130 pi 1e-12 / (w1 + w2), the rate that `apply` in `sharedRoots` uses, times the mass that it moves. Grown locs that are one body: `bonds`
   * @source `sharedRoots`; for combined locs an assumption
   * @limits none
   */
  function links(strands,settings){
    const found=sharedRoots(strands,settings);
    return [...(found?.stations??[]).map(({A,B,weight,ref,a,b})=>({a,i:A.i+1,s:A.b,b,j:B.i+1,u:B.b,stiff:weight*1.3e5*PI*1e-12/(A.w+B.w),ref})),...bonds(strands)];
  }
  /** What the rest of the simulator may call. The last argument is the living scalp of the case,
   * {lift(p, out), rootOf(id)} of lab/scalp/index.js. Without it the head does not give way and every
   * number is what it was before the scalp existed.
   */
  global.LabEngine={
    generate,join,jointStats,settleOverhang,ground,links,unite,comeDown,
    pull:(strands,id,index,target,settings,scalp)=>withSkin(scalp,()=>pull(strands,id,index,target,settings)),
    metrics:(strands,scalp)=>withSkin(scalp,()=>metrics(strands)),
    settle:(strands,settings,scalp)=>withSkin(scalp,()=>settle(strands,settings)),
    follow:(strands,before,scalp)=>withSkin(scalp,()=>followRoots(strands,before)),
    touch:(strands,p,r,scalp)=>withSkin(scalp,()=>support(p,r,wholeHead(strands),true)),
    dynamics(strands,settings,drive,scalp){
      const solver=withSkin(scalp,()=>dynamics(strands,settings,drive??null));
      return {
        step:(...a)=>withSkin(scalp,()=>solver.step(...a)),
        reset:(...a)=>withSkin(scalp,()=>solver.reset(...a)),
        resolve:()=>withSkin(scalp,()=>solver.resolve()),
        checkpoint:solver.checkpoint,get massKg(){return solver.massKg}
      };
    }
  };
})(typeof window==='undefined'?globalThis:window);
