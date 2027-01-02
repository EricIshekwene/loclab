// Every number that stands in the program of the growth engine and is neither a variable of a person (variables.js) nor a free number of the laws of
// growth (laws.js): what it is, in which range it may lie, where it comes from. The documentation and the study of what each of them does
// (proof/numbers.mjs) are made from this list. numbers.test.mjs checks that every number of the program is in it and that it says what the program says.
//
//   text      a piece of the program in which the number stands between « and ». Without these signs it occurs there once
//   range     lowest and highest value that is possible, or null: nothing to choose
//   evidence  measured      a published measurement
//             derived       calculated from measurements, or from the strand physics of this project
//             professional  experience of people who wear or make locs
//             hypothesis    what authors suppose
//             assumption    nobody measured it: a choice within the range
//             unit          a unit, or the usual case against which something else is counted
//             maths         part of a formula            computing   size of a list, rounding, how a day is cut up: no property of hair
//             same          stands for a number that is described in another row
//   ids       rows of the research files behind it, or who measured it in words
const measured='measured',derived='derived',professional='professional',hypothesis='hypothesis',assumption='assumption',unit='unit',maths='maths',computing='computing',same='same'
const rows=[],mark=/«([^»]*)»/
/** Rows of one file: [text, what it is, unit, range, evidence, ids, remark]. */
function of(file,list){
 for(const [text,what,per,range,evidence,ids='',note='']of list){const inside=mark.exec(text);rows.push(Object.freeze({file,text:text.replace(mark,'$1'),at:inside?inside.index:-1,value:inside?Number(inside[1]):NaN,what,unit:per,low:range?range[0]:null,high:range?range[1]:null,evidence,ids,note}))}
}
/** Stretches of a program whose other numbers all belong to one calculation: from the line with the text `from` to the line with the text `to` (without a text: from the beginning or to the end of the file), so many numbers. Somebody who puts a number in there has to say here what it is. */
const parts=[]
const within=(file,list)=>{for(const [from,to,count,what,evidence]of list)parts.push(Object.freeze({file,from,to,count,what,evidence}))}
/** Rows that share one description. */
const all=(file,what,evidence,list)=>of(file,list.map(text=>[text,what,'',null,evidence]))
of('life.js',[
 ['weekly=«7»','Somebody who separates the roots every day is counted as if it happened every so many days','days',[1,14],assumption,'','what has crossed in seven days slides out as easily as what has crossed in one'],
 ['cotton:«1.7»','Grip of a cotton pillow on hair, over that of hair on hair','x',[1.4,2],measured,'07-D23, S15','a seller of silk pillows measured it'],
 ['satin:«1.1»','Grip of satin or silk on hair','x',[.9,1.3],measured,'07-D23, S15','the same test'],
 ['hand:«1.6»','Grip of a wet hand that washes','x',[1.2,2],assumption],
 ['touch:«1.3»','Grip of a hand that only touches hair, or of a band round it','x',[1,1.6],assumption],
 ['wool:«2»','Grip of a wool hat','x',[1.6,2.6],assumption],
 ['foam:«1.7»','Grip of the foam in a helmet','x',[1.3,2.1],assumption,'','taken like cotton'],
 ['hair:«1»}','Grip of hair on hair: everything else is counted against it','x',null,unit],
 ['rise(grip,«.8»,2.2)','Grip up to which a thing only slides over hair','x',[.6,1],assumption,'04-FEL-004, 005','that there is a gate near 1 was seen in wool'],
 ['rise(grip,.8,«2.2»)','Grip from which a thing drags all hair along','x',[1.6,3],assumption,'04-FEL-004, 005'],
 ['pillow=«4.5»','Pressure of a head on a pillow','kPa',[2.5,7],measured,'07-S12 to S14'],
 ['.93-side),«.07»]','Share of the night on the face; the back gets what is left','share',[.03,.15],measured,'07-S01 to S03'],
 ['max(0,«.93»-side)','Share of the night on the sides and the back together','share',null,derived,'07-S01 to S03','what the face leaves'],
 ['lying<4?«.2»*s','Share of a night that is spent as usual when somebody lies "mostly" on one side','share',[0,.4],assumption],
 ['i===lying?«.8»:0','Share of such a night on that side','share',null,derived,'','the rest of it'],
 ['return max(«.02»,share[0]','Every place of the head carries at least so much of a night, because the head turns','share',[.005,.05],assumption,'07-S06','20 larger turns in a night'],
 ['share[0]*rise(-x,«.2»,.8)','A place begins to touch the pillow when its direction points so far to it (1 = straight at it)','share',[0,.4],assumption],
 ['share[0]*rise(-x,.2,«.8»)','A place carries all of it from this direction on','share',[.6,1],assumption],
 ['share[1]*rise(x,«.2»,.8)','the same for the other side','share',null,same],['share[1]*rise(x,.2,«.8»)','the same for the other side','share',null,same],
 ['share[2]*rise(y,«.2»,.8)','the same for the back','share',null,same],['share[2]*rise(y,.2,«.8»)','the same for the back','share',null,same],
 ['share[3]*rise(-y,«.2»,.8)','the same for the face','share',null,same],['share[3]*rise(-y,.2,«.8»)','the same for the face','share',null,same],
 ['leans=([,y])=>rise(y,«.2»,.8)','the same for a headrest','share',null,same],['leans=([,y])=>rise(y,.2,«.8»)','the same for a headrest','share',null,same],
 ['hanging={at:«60»','Way along a loc over which it stops lying where it grows and lies where locs hang','mm',[30,100],assumption,'','about the way from the top of the head to where it gets steep'],
 ['pressure/«5»,.82)','Force of a washing hand for which the pressure below holds','N',null,unit,'07-D14'],
 ['kPa=«4.7»*pow','Pressure of a washing fingertip at 5 N','kPa',[3,7],derived,'07-D14'],
 ['pow(pressure/5,«.82»)','The pressure rises with this power of the force, because a pressed fingertip gets wider','',[.6,1],derived,'07-D14'],
 ['minutes/«3»,kPa','Minutes of a usual wash','min',null,unit,'07-D13'],
 ["kind:'wash',rubs,kPa,reach:«30»",'Way of one rub in a wash','mm',[10,50],derived,'07-X02'],
 ["grip:grips.hand,wet:true,deep:«40»},{kind:'squeeze'",'Way from the skin over which the rubbing of the scalp fades','mm',[20,60],assumption],
 ['rubs:«.3»*rubs','Rubs in the length of the hair, against those on the scalp','share',[.1,.6],assumption],
 ["rubs:.3*rubs,kPa,reach:«10»",'Way of one squeeze of the length','mm',[3,20],assumption],
 ['hours=«7.5»','Hours in bed in a usual night','h',[6.5,8.5],measured,'07-S05'],
 ['nightSlip*hours/«7.5»*luck','the same: the moves were counted for it','h',null,same],
 ['cover===2?«.5»:1','A bonnet goes along with the other half of the moves','share',[.2,.8],assumption],
 ['kPa:pillow,reach:«13»','Way that hair moves on the pillow in one small turn of the head','mm',[5,25],derived,'07-D10'],
 ['[[«1.86»,.3],','Steps a second of a walk','1/s',[1.6,2.1],measured,'07-M08'],['[[1.86,«.3»],','Acceleration of the head in a walk','g',[.2,.5],measured,'07-M09'],
 ['[«2.7»,1.35]','Steps a second of a run','1/s',[2.4,3],measured,'07-M10'],['[2.7,«1.35»]','Acceleration of the head in a run','g',[1,2],measured,'07-M11'],
 [',[«2»,.6]]','Steps a second of dancing','1/s',[1.5,3],assumption],[',[2,«.6»]]','Acceleration of the head in dancing','g',[.3,1.2],assumption],
 ['??[«1.86»,.3]','a walk once more, for a list that ends','1/s',null,same],['??[1.86,«.3»]','a walk once more','g',null,same],
 ['minutes*«60»*hz','Seconds in a minute','s',null,unit],
 ['hz,g,reach:«10»','Way that swinging locs slide along each other','mm',[4,25],assumption],
 ['bends={way:«13»','Way of a stroke that bends a firm loc as much as a roll in bed: that of such a roll','mm',null,same],
 ['way:13,swings:«.17»','How far a swinging loc is bent for each g, against a roll in bed','share',[.04,.5],assumption,'','worked out for a loc of 57 mm and .46 g with a stiffness of 8 to 13 N mm²; longer locs bend more near the skin and less further out'],
 ['[[«1»,grips.cotton],[1.5','Pressure of a cap','kPa',[.3,2],assumption],['[«1.5»,grips.wool]','Pressure of a wool hat','kPa',[.5,3],assumption],['[«3»,grips.foam]','Pressure of a helmet','kPa',[2,5],measured,'07-H01'],
 ['[«1»,grips.satin]','Pressure of a satin scarf','kPa',[.3,2],assumption],['[«1»,grips.cotton]][what]','Pressure of a cotton scarf or turban','kPa',[.3,2],assumption],
 ['rubs:«1640»*.003*hours','Turns of the head in an hour at work','1/h',[800,2500],measured,'07-M04'],
 ['1640*«.003»*hours','Share of them in which the cover slips on the hair','share',[.0005,.02],assumption,'','5 an hour. Makers of locs say that a hat drags over them when it is put on or taken off and with turns of the head, and that hours under a snug one slow the matting of new locs'],
 ['hours,kPa,reach:«10»','Way of such a slip','mm',[3,20],assumption],
 ['deep:what===4?Infinity:«60»','Way from the skin up to which a cover reaches','mm',[30,90],assumption],
 ['tiedAt=[0,«.8»,.6]','Where the band of a ponytail sits: how far back','',[.3,.95],assumption],['tiedAt=[0,.8,«.6»]','and how high, together one direction from the middle of the head','',[-.2,.95],assumption],['round=«90»','Mean radius of a head, for the way from a root to the band','mm',[80,100],derived,'09'],['slack=«10»','How much longer the way is than the shortest over the skin','mm',[0,40],assumption],
 ["what===2)return {from:0,to:«1e9»",'To the end of the loc, however long it is','mm',null,computing],['to:1e9,pulls:min(«20»,long/2)','Where a roll takes hold of a loc and pulls at its root, from the skin','mm',[5,60],assumption],
 ["what===3)return long>«40»",'Locs are twisted with each other from this length on','mm',[20,100],assumption],['?{from:«15»,to:1e9,pulls:20','Where a twist of two locs begins, from the skin: a finger\'s width','mm',[3,40],assumption],['?{from:15,to:«1e9»,pulls:20','To the end of the loc','mm',null,computing],['to:1e9,pulls:«20»,band:long-15','Where such a twist pulls','mm',[5,60],assumption],['pulls:20,band:long-«15»','Where the band at its end sits, from the end','mm',[5,40],assumption],
 ['?{from:band-«20»','Locs lie pressed against each other so far on both sides of a band','mm',[5,60],assumption],['to:what===1?«1e9»','To the end of the loc','mm',null,computing],['?1e9:band+«20»','the same on the other side','mm',null,same],
 ['rubs:«30»*minutes','Strokes of the arms in a minute of swimming: each moves the hair once','1/min',[15,60],assumption],
 ['rubs:30*minutes,kPa:«.3»','Pressure between locs in moving water','kPa',[.1,1],assumption],
 ['kPa:.3,reach:«20»','Way that they slide along each other there','mm',[10,40],assumption],
 ['nightSlip*hours/«7.5»,kPa:3','Hours in bed for which the moves were counted','h',null,same],
 ['7.5,kPa:«3»,reach:13','Pressure of a head on a headrest','kPa',[1.5,4.5],assumption],
 ['kPa:3,reach:«13»','Way of hair on a headrest, as on a pillow','mm',null,same],
 ['rubs:«10»*times','Rubs of a nail each time that somebody scratches','',[4,20],assumption],
 ['times,kPa:«8.2»','Pressure of a scratching fingertip: a hard hand','kPa',[5,15],derived,'07-D14'],
 ["kPa:8.2,reach:«10»",'Way of a scratch','mm',[5,25],assumption],['wet:false,deep:«10»','Way from the skin up to which scratching reaches','mm',[5,20],assumption],
 ["kind:'towel',rubs,kPa:«4.7»",'Pressure of a towel: that of a washing hand','kPa',null,same],["kPa:4.7,reach:«30»",'Way of a towel','mm',null,same],
 ['strokes,kPa:pillow,reach:«50»','Way of a brush through hair in one stroke at one place','mm',[20,100],assumption],
 ['rubs:«60»*hours','Small moves an hour under a band that ties locs together','1/h',[20,200],assumption],
 ['hours*«3»/bends.way','the way of such a move, as below','mm',null,same],['bends.way,kPa:«2»','Pressure of such a band','kPa',[.5,5],assumption],['kPa:2,reach:«3»','Way of a move under it','mm',[1,8],assumption],
 ['what===0?«.1»:1','Sweat of a walk against that of a run','share',[0,.3],assumption],
 [')*«50»*minutes','Sweat of the scalp in 45 minutes of hard sport','g',[20,90],measured,'07-D20'],['minutes/«45»/40','those 45 minutes','min',null,unit,'07-D20'],
 ['/45/«40»)','Water that the hair of a head takes up','g',[25,60],derived,'07-D20','a third of its weight'],
 ['sweatMm=«20»','Way from the skin over which sweat wets a loc','mm',[10,40],assumption],
 ['mist=humidity=>«.04»','Share of a full wetting that the dampest air brings in a day','share',[.01,.1],assumption,'03-FRI-093; 02-COI-081'],
 ['rise(humidity,«60»,95)','Humidity from which damp air is felt','%',[50,75],derived,'03-FRI-093; 02-COI-081'],['rise(humidity,60,«95»)','Humidity of its full effect','%',[85,100],derived,'03-FRI-093'],
 ['e.day+«7»*e.weeks','Days in a week','days',null,unit],['scratches:«20»','How often somebody with lice scratches one place in a day','1/day',[5,60],assumption],
 ['v.washEvery:«7»*v.retwistEvery','Days in a week','days',null,unit],
 ['every*(1+«.15»*bell','Habits come early or late by so much (standard deviation)','share',[.05,.3],assumption],
 ['let until=day+«64»','How far the calendar is worked out ahead at first','days',null,computing],['until>«1e7»)return','Day after which nothing is looked for any more','days',null,computing],
 ['return exp(«.3»*bell','One night is more restless than another by so much (standard deviation of the logarithm)','',[.1,.6],assumption],['day)-«.045»)','Half of its square, so that the mean stays 1','',null,derived],
 ['rubs:2*«16»*v.touches','Hours awake in a day','h',null,derived,'07-S05'],['v.touches*«20»/650','Scalp under a hand that touches','cm²',[10,40],assumption,'07-T01'],['20/«650»,kPa','Scalp with hair on a head','cm²',[490,700],assumption,'09-G01','measured: 492 cm² of scalp with hair; the map of this head has 553'],
 ['rubs:«2»*16','Moves of a hand each time that it touches hair','',[1,6],assumption],["650,kPa:«1»,reach",'Pressure of a hand that touches','kPa',[.3,3],assumption],['650,kPa:1,reach:«20»','Way of such a move','mm',[5,50],assumption],
 ['(v.flakes??0)*«.5»','How often somebody with a usual scalp scratches one place in a day','1/day',[.1,2],assumption],
 ['day%«7»===2||','Sport comes on two days of the week, always the same','days',null,computing],['||day%«7»===5','the same','days',null,same],['===«5»)){const o','the same','days',null,same],
 ['minutes:«30»*sport','Half an hour for each hour a week, on two days','min',null,derived]
])
of('wear.js',[
 ['scales={start:«7»','Scale layers of a hair at the root','layers',[5,10],measured,'08-A01'],
 ['bare:«1.5»','Scale layers below which a hair frays and breaks','layers',[.8,2.5],hypothesis,'08-A06, A11, A12','bare hair is hardly ever seen'],
 ['perStroke:«3e-5»,low','Scale layers that one move on a cotton pillow takes from a hair that lies outside','layers',[1e-5,1.3e-4],derived,'08-A05','from combed hair over the friction work'],
 ['low:«1e-5»,high','its range','layers',null,same],['high:«1.3e-4»','its range','layers',null,same],
 ['outside={share:«.22»','Share of the hairs of a loc of 700 hairs that lie in its outer skin','share',[.13,.32],assumption,'08-J12'],
 ['inside:«.1»}','Wear of the hairs inside against those outside','share',[0,.3],assumption,'08-J13'],
 ['s.kPa)/«4.5»*s.reach','Pressure on a pillow, for which the wear above was counted','kPa',null,same],['s.reach/«13»*','Way on a pillow','mm',null,same],['(s.grip/«1.7»)','Grip of cotton','x',null,same],
 [')**«2»\n','Wear goes with this power of the grip, because a rough thing takes more','',[1,3],assumption],
 ['perDose:«.103»','Strength that hair in the sun loses, as the exponent of e, for 10,000 langleys','1/dose',[.07,.14],derived,'08-C13','fitted to four groups of hair that lay in the sun for ten weeks'],
 ['perHour:«27»','Sun in an hour outdoors, mean over the year and the day','langleys',[12,42],derived,'08-C13'],
 ['lit:1/«3»}','One outer hair in so many lies in the light','',[2,5],assumption,'','a round loc under others shows the sky about a third'],
 ['lint={perStroke:«7e-5»','Specks of lint for each cm of loc and stroke over cotton','1/cm',[1e-5,5e-4],assumption,'08-G01','about two a year on each cm; nobody counted it'],
 ['washedOut:«.05»','Share of the lint that a wash takes out','share',[.01,.3],assumption],
 ['catches:«5»','How often a hair catches in a comb for each 50 mm of loose hair','',[1,20],assumption],
 ['catches:5,at:«.156»','How hard it catches (share of its strength, spread like e^(-x))','share',null,derived,'08-B06','so that .25 hairs a month break with one combing a day'],
 ['strokes:«10»}','Strokes of a brush that go over every hair once','',[4,30],assumption],
 ['pulls={mean:«1»','Mean of the strongest pull of a day on one loc','N',[.5,2],assumption],
 ['together:«.6»','Share of the strength of its hairs that a loc bears, because they are not all taut at once','share',[.3,.9],assumption],
 ['touches:«12.7»','Hands in the hair an hour for which that pull holds','1/h',null,same,'07-T01'],
 ['sun.lit/«10000»','Langleys in one dose','',null,unit],
 ['weight={hangs:«.7»','Share of the weight of a loc that its new growth carries; the rest lies on the head and the shoulders','share',[.3,1],assumption],
 ['wet:«2.5»','Weight of a soaked loc against a dry one','x',[2,6],professional,'08-F04, 05-W03','two people with locs who were weighed dry and wet'],
 ['newton:«1.3e-6»*9.81','Density of hair','kg/mm³',null,measured,'1.3 g/cm³, textbook value'],['1.3e-6*«9.81»}','Gravity','m/s²',null,unit],
 ['soft={bend:«.45»','Bending stiffness of wet hair against dry hair','x',[.35,.6],measured,'04-FIB'],['twist:«.246»}','Twisting stiffness of wet hair against dry hair','x',[.15,.4],measured,'04-FIB'],
 ['twistAgainstBend=«.74»','Twisting stiffness of a dry hair of this flat shape against its bending stiffness','x',[.5,.9],derived,'04-FIB'],
 ['return «.5»*B*(c2*q-k)','Half of a square: energy of a spring','',null,maths],['+«.5»*D*(s*c*q-t)','the same','',null,maths],['e=«1e-4»','Step for a slope','',null,maths]
])
of('agents.js',[
 ...[[20,4.2],[30,4],[50,3.8],[60,3.8],[71,3.25],[82,2.9],[96,2.1],[100,1.65]].flatMap(([h,x])=>[[`[«${h}»,${x}]`,'Humidity at which the stiffness of textured hair was measured','%',null,measured,'FIB-057'],[`[${h},«${x}»]`,'Stiffness of that hair there; only its ratio to the value at 50 % counts','GPa',[x-.1,x+.1],measured,'FIB-057','read from a figure']]),
 ...[[15,.76],[45,.74],[65,.66],[74,.55],[82,.49]].flatMap(([h,x])=>{const t=String(x).slice(1);return [[`[«${h}»,${t}]`,'Humidity for which the set of dried hair was calculated from its measured law','%',null,derived,'03-FRI-091'],[`[${h},«${t}»]`,'Share of its dried-in shape that hair still has after a day','share',[x-.05,x+.05],derived,'03-FRI-090, 091']]}),
 ['[«98»,0],[100,0]','Humidity at which hair holds a quarter of its weight in water, so that nothing of its dried-in shape is left','%',[95,100],derived,'03-FRI-092'],['read(keptIn,«50»)','Humidity of a usual day','%',null,unit],
 ["'In the air',hours:«10»}",'Hours until a loc 8 mm thick is dry in the air','h',[4,24],derived,'03-FRI-084, 085, 088'],
 ["'Towel, then air',hours:«6.5»",'the same after a towel','h',[3,16],assumption,'','a towel takes about a third of the water'],
 ['rubs:«15»','Rubs of the towel at each place','',[0,60],assumption,'07-X05'],
 ["'Hood dryer',hours:«1»}",'the same under a hood','h',[.75,1.25],professional,'03-FRI-086'],
 ["'Blow dryer',hours:«.5»",'the same with a blow dryer, for the surface','h',[.3,2],professional,'07-W19'],
 ['pulls:«.5»}]','Share of its coil that loose hair loses under a dryer and a comb until it gets wet again','share',[.2,.8],assumption],
 ['bed:«8.5»','Hours between the wash and the night','h',[2,14],assumption],
 ['soft:1/«.45»','Stiffness of wet hair against dry hair','x',[.35,.6],measured,'04-FIB'],
 ['const area=«650»','Scalp with hair on a head','cm²',[490,700],assumption,'09-G01','measured: 492 cm² of scalp with hair; the map of this head has 553'],['perMm=«4.47e-3»*','Cross-section of a usual hair','mm²',null,derived,'from its two widths'],['4.47e-3*«1.3e-3»','Density of hair','g/mm³',null,measured,'1.3 g/cm³, textbook value'],
 ["'Gel',gel:1,solid:«.05»",'Share of gel that is no water','share',[.02,.1],assumption],["solid:.05,stays:«.05»,grams:10",'Share of that which later washes leave in','share',[0,.3],assumption],["stays:.05,grams:«10»,wets:.2}",'Gel on a whole head that gives its full hold','g',[5,40],assumption],["grams:10,wets:«.2»}",'How far that gel wets the hair','share',[.1,.5],assumption],
 ["oil:1,solid:1,stays:«.1»,grams:4",'Share of oil that later washes leave in','share',[.02,.3],assumption],["solid:1,stays:.1,grams:«4»",'Oil on a whole head that gives its full effect','g',[2,20],assumption],["grams:4,at:«.01»}",'Oil against the weight of the hair that gives 63 % of that','share',[.003,.03],assumption],
 ["'Wax',gel:«.7»",'Hold of wax against that of gel','share',[.4,1],assumption],["gel:.7,oil:«.3»",'Wax makes hair slide as so much oil does','share',[0,.6],assumption],["solid:1,stays:«.8»",'Share of wax that later washes leave in','share',[.5,1],professional,'','people who make locs say that it does not wash out'],["stays:.8,grams:«8»",'Wax on a whole head','g',[4,40],assumption],["grams:8,at:«.01»}",'the same as for oil','share',null,same],
 ["conditioner',oil:1,solid:«.15»",'Share of a leave-in conditioner that is no water','share',[.05,.3],assumption],["solid:.15,stays:«.1»",'Share of that which later washes leave in','share',[.02,.3],assumption],["solid:.15,stays:.1,grams:«8»",'Conditioner on a whole head','g',[4,30],assumption],["grams:8,at:«.003»",'Conditioner against the weight of the hair that gives 63 % of its effect','share',[.001,.01],assumption],["at:.003,wets:«.2»",'How far it wets the hair','share',[.1,.5],assumption],
 ["'Spray',oil:«.2»",'A spray makes hair slide as so much oil does','share',[0,.5],assumption],["oil:.2,solid:«.01»",'Share of a spray that is no water','share',[.002,.03],assumption],["solid:.01,stays:«.05»",'Share of that which later washes leave in','share',[0,.3],assumption],["stays:.05,grams:«20»",'Spray on a whole head','g',[5,60],assumption],["grams:20,at:«.001»",'Spray against the weight of the hair that gives 63 % of its effect','share',[.0003,.003],assumption],["at:.001,wets:«.5»",'How far it wets the hair','share',[.2,.9],assumption],
 ['surface={oils:«.25»','Share of the friction that grease takes away','share',[.2,.35],measured,'03-FRI-039, 032'],['films:«.2»','Share of the friction that old product takes away','share',[.05,.4],assumption,'08-G04'],['filmAt:«.05»','Old product against the weight of the hair at which half of that is reached','share',[.02,.15],assumption],
 ['gels:«.9»','Share of a stroke that dried gel keeps off','share',[.5,1],assumption,'03-FRI-095, 096'],['gelLasts:«400»','Strokes over cotton after which gel holds 2.7 times less','',[100,1500],derived,'06-P19','a retwist stays neat for about ten days'],
 ['flattens:«.5»','How flat a soft loc gets that dries under the head (1 - thickness / width)','share',[.2,.7],assumption,'05-F06'],['flatAt:«100»','Strokes until then','',[30,500],assumption],['rinses:«.1»','Share of old product that a shampoo takes out','share',[.02,.4],assumption],['sticks:«3»','How many times more lint a fully coated loc catches','x',[1,10],assumption],
 ['curlDrag:«1.3»','How the hold of a tangle falls with the curl of the hair (exponent)','',[.9,1.8],derived,'strand physics of this project'],['curlLeast:«.05»','Share of that hold which is left in straight hair','share',[.01,.1],derived,'strand physics of this project'],['curlTouch:«.27»','Places where a straight hair touches others, against a curly one','share',[.2,.35],derived,'strand physics of this project'],['curlHooks:«2.7»','How the hooking of two coils falls with the curl (exponent)','',[1.5,4],derived,'strand physics of this project'],['curlLasts:«2»','How the pull of a stroke falls with the curl (exponent)','',[1,4],assumption,'','a coil is a spring whose stiffness goes with the square of its curvature'],
 ['lime=«.0008»','Lime that one wash in hard water leaves, against the weight of the hair','share',[.0003,.002],derived,'03-FRI-112'],
 ["'Water',soap:«.2»",'Share of the grease that water alone takes out','share',[.05,.4],assumption],["'Shampoo',soap:«.9»",'Share of the grease that shampoo takes out','share',[.7,1],assumption],["soap:.9,leaves:«.0008»}",'Shampoo that stays, against the weight of the hair','share',[.0002,.003],derived,'07-W31, W33'],["conditioner',soap:«.9»",'the same with conditioner','share',null,same],["soap:.9,leaves:«.0012»",'Shampoo and conditioner that stay','share',[.0003,.005],assumption],["leaves:.0012,oil:«.3»",'Share of the full effect of grease that conditioner leaves','share',[.1,.6],assumption],
 ['conditioned=«.71»','Friction of wet hair with conditioner against wet hair without it','x',[.61,.75],measured,'03-FRI-032, 037'],
 ['sebum={perDay:«.25»','Share of its full effect that grease of the scalp gains beside the skin in a day','share',[.05,1],assumption,'03-FRI-111'],['reach:«10»}','Way along a loc over which it fades','mm',[3,60],assumption,'03-FRI-111'],
 ['flaking=«.004»','Specks of skin that a usual scalp leaves in each cm of a loc beside it in a day','1/cm',[.0005,.03],assumption],
 ['sound:«.925»-','Strength that a mild bleach leaves','share',[.85,.97],measured,'08-C05'],['-«.285»*strong,rough','A strong bleach takes so much more','share',[.15,.5],measured,'08-C09'],['rough:1+«.5»*strong','Friction of strongly bleached hair: so much more','x',[.2,1],assumption,'03-FRI-036'],['layers:1+«4»*strong','Scale layers that strong bleach takes on top of the one of mild bleach','layers',[2,6],derived,'08-C17'],['dark:«.5»-','Share of its dark colour after a mild bleach','share',[.3,.7],assumption],['.5-«.4»*strong','A strong bleach takes so much more','share',[.3,.5],assumption],
 ['sound:«.936»','Strength that permanent colour leaves','share',[.85,1],measured,'08-C05'],['rough:«1.1»,layers:.5','Friction of coloured hair','x',[1,1.4],assumption],['rough:1.1,layers:«.5»','Scale layers that colour takes','layers',[0,2],assumption],
 ['rough:«1.05»','Friction after henna','x',[1,1.2],assumption],
 ['sound:«.562»','Strength that a relaxer or a perm leaves (wet)','share',[.4,.8],measured,'08-C06'],['rough:«1.2»','Friction of relaxed hair','x',[1.1,1.5],measured,'03-FRI-028'],['layers:2,curled:«.05»','Share of its curl that a relaxer leaves','share',[0,.3],assumption],['rough:1.2,layers:«2»','Scale layers that a relaxer takes','layers',[0,4],assumption],
 ['heated(«200»,40)','Hair that was straightened before day 0: temperature of the iron','°C',[170,230],assumption],['heated(200,«40»)','and ten passes of 4 s','s',[5,120],assumption],
 ['const inside=«.5»','Share of a treatment that reaches the inside of a loc','share',[.1,1],assumption],
 ['rise(degrees,«140»,210)','Temperature at which the curl begins to go for good','°C',[120,160],derived,'02-COI-085','measured on afro hair: 163 to 177 °C'],['rise(degrees,140,«210»)','Temperature at which all of it goes','°C',[185,230],derived,'02-COI-085'],['exp(-seconds/«10»)','Seconds after which 63 % of that has happened','s',[2,30],assumption],['sound:1-«.3»*lost','Strength that such heat takes','share',[.1,.6],assumption],['rough:1+«.2»*lost','Friction that it adds','x',[0,.6],assumption],['curled:1-«.9»*lost','Share of the curl that it takes at most','share',[.6,1],assumption],
 ['exp(-«.011»)','Strength that one drying with hot air takes','share',[.003,.02],measured,'08-C18'],
 ['max(«.37»,1-.0064*hours)','Strength that pool water leaves at least: nobody measured beyond it','share',null,measured,'08-C05 to C07'],['1-«.0064»*hours','Strength that an hour in pool water takes','share',[.003,.01],measured,'08-C04'],['rough:«2.1»','Friction of hair after many hours in pool water','x',[1.5,2.5],measured,'08-C01, C02'],['exp(-hours/«8»)','Hours after which 63 % of that is reached','h',[3,15],derived,'08-C01, C02'],['layers:«.05»*hours','Scale layers that an hour in pool water takes','layers',[0,.2],assumption],['dark:exp(-«.02»*hours)','Share of the dark colour that an hour in pool water takes','share',[0,.05],assumption],
 ['now<=«.37»)return','Strength below which losses no longer add up, because nobody measured it','share',null,same],['now-loss>=«.37»','the same','share',null,same],['return «.37»*exp','the same','share',null,same],['now-«.37»)/loss','the same','share',null,same]
])
of('agents.js',[
 ['*(«.3»+.7*depth)','Share of a lost curl that the loc shows at once, whatever the depth','share',[0,1],assumption],['(.3+«.7»*depth)','and with the depth','share',null,same],
 ['min(«7»,loc.worn[i]+t.layers)','Scale layers of a hair at the root','layers',null,same],['min(«7»,loc.wornIn[i]','the same','layers',null,same],
 ['tension={fades:«42»','Days after which 63 % of a pull at the roots is forgotten','days',[14,120],assumption,'06-W01 to W04, 08-D01 to D04'],['stands:«5»','Retwists in a short time that half of the holes stand','',[3,9],assumption,'06-W01 to W04, 08-D01 to D04','so that a retwist every two weeks thins the roots within a year and one every five weeks does not'],['spread:«.35»','How much holes differ in that (standard deviation of the logarithm)','',[.1,.8],assumption],['lost:«.15»','Chance that a hole that gave way closes for good','share',[.02,.5],assumption,'08-I01, I03'],['pull:«1»,least','Pull on one loc for a day that counts like one retwist','N',[.3,3],assumption],['least:«1.2»','Sum of pulls below which no hole gives way','',[1,2.5],assumption],
 ['rootPull={growing:«.7»','Pull that draws a growing hair out of the skin','N',[.3,1.2],measured,'','a page on hair roots that names no study: 50 to 100 g'],['resting:«.35»','Pull that draws a resting hair out of the skin','N',[.1,.6],measured,'','the same page: 20 to 50 g'],['ready:«.03»','Pull that draws a hair out that is ready to fall','N',[.005,.1],assumption]
])
of('roots.js',[
 ['tips:«.84»','Distance from hole to hole over which the partners of a young tip get 2.7 times fewer','mm',[.6,1.8],derived,'strand physics of this project','two seeds of wet 4C hair, 18 tips'],['roots:«1.4»','the same for the root end of a fallen hair','mm',[1,2.5],derived,'strand physics of this project','20 root ends'],['hooks:«.7»','the same for coils that hook','mm',[.5,1.5],derived,'strand physics of this project'],
 ['tangle:«.9e-3»','Force that one winding holds when a hair is drawn out slowly','N',[.5e-3,1.5e-3],derived,'strand physics of this project','93 single hairs'],['drag:«.44»','Windings that 1 mm of hair in the loose patch is worth','1/mm',[.25,.7],derived,'strand physics of this project'],['at:«.022»','Packing of that patch','share',null,derived,'strand physics of this project'],['power:«1.5»','How drag grows with the packing (exponent)','',[1.2,2.5],derived,'strand physics of this project'],['damp:«.54»','Pull out of wet hair against dry hair','x',[.4,.75],derived,'strand physics of this project','20 hairs, each once dry and once wet'],
 ['bend:«4000»*PI','Stiffness of the hair in the strand physics','MPa',null,derived,'strand physics of this project'],['PI/4*«.049»*','Half of the wide side of its section','mm',null,measured,'01-F'],['.049*«.029»*.029*.029,','Half of its narrow side','mm',null,measured,'01-F'],['.049*.029*«.029»*.029,','the same','mm',null,same],['.049*.029*.029*«.029»,','the same','mm',null,same],
 ['straight:«.57»','Pull that takes half of the coil out of a hair, against stiffness x curvature²','x',[.4,.9],derived,'strand physics of this project'],
 ['young:«.18»','Friction of hair on hair along the scales','',[.1,.3],measured,'03-FRI-030'],['fallen:«.38»','Friction against the scales','',[.25,.6],measured,'03-FRI-030'],['wet:«1.45»','Friction of wet hair against dry hair','x',[1.2,1.8],measured,'03-FRI-032'],
 ['hair:«.5»','Force that breaks a usual hair','N',[.35,.64],measured,'03; 08'],['knot:«.35»','Force that breaks it where it has a knot','N',[.2,.5],assumption],['damp:«.79»','Strength of wet hair against dry hair','x',[.7,.98],measured,'08; a second study of one man: .97'],['fast:«.061»','How the strength grows with the speed of the pull (exponent)','',[.03,.1],measured,'Yang et al. 2017'],
 ["'Fingers',over:«25»",'Loc along which a finger loads the hairs together','mm',[10,40],assumption],["'Steel comb tail',over:«5»",'the same for the tail of a comb','mm',[2,12],assumption],["'Hook',over:«2»",'the same for a hook','mm',[1,5],assumption],["'Scissors',over:«5»",'the same for scissors','mm',[2,20],assumption],
 ['joined={touching:«1»','Force from which two locs are called joined; only a word','N',[.3,3],assumption,'06-G07'],['grown:«6»','Force from which they are called one body; only a word','N',[3,15],assumption,'06-S, D'],
 ['hand={force:«6»','Pull of a hand that separates roots','N',[3,15],professional,'06-S, D'],['lift:«2»','Height over the skin at which the finger goes in','mm',[1,5],assumption,'06-S02'],['speed:«20»','Speed of that pull','mm/s',[5,200],assumption,'','that of the pulls in the strand physics'],
 ['mostBorders=«31»','Neighbours that one loc can have at most','',null,computing],['<«1e-6»,from=','Rounding','',null,computing],['count>=«30»?6:3','Holes from which the plan of a section is fitted with a square term','',null,maths],['>=30?«6»:3','Terms of that fit','',null,maths],['2*at(«5»,c)','one of them','',null,maths],
 ['who[k],0)-«.5»)*side','Middle of a square','',null,maths],['who[k],1)-«.5»)*side','the same','',null,maths],['min(«64»,round(sq','Cells of the map of a section','',null,computing],['(a/size+«.5»)*n','Middle of a cell','',null,maths],['/step+«1e-9»)','Rounding','',null,computing],
 ['besideKnot=«1e-3»','Distance from a knot at which a hair breaks','mm',null,computing],['tangles>=«1e300»?','Stands for "holds for ever"','',null,computing],['r<«1e-3»?r/2','Where a formula is replaced by its first term','',null,maths],
 ['softer=«.37»','Stiffness of the coil of a wet hair against a dry one','x',[.25,.45],derived,'strand physics of this project; 04-FIB'],
 ['gen,«32»*loc.day','Counting of draws','',null,computing],['z<=far;z+=«5»)','Step at which the join of two roots is looked at','mm',null,computing],['min(«5»,over),R=','the same','mm',null,same],['R.at(lift)-«1e-9»)','Rounding','',null,computing],['step:min(«5»,over)','the same step','mm',null,same],['min(«5»*(close','the same step','mm',null,same]
])
of('loc.js',[
 ['young=«4000»,wetYoung','Stiffness of dry hair','MPa',[2700,4600],measured,'04-FIB','2.7 to 4.6 GPa; a person has a stiffness of its own on top of it'],['wetYoung=«.45»','Stiffness of wet hair against dry hair','x',[.35,.6],measured,'04-FIB'],
 ['const luckEvery=«32»','Days after which the luck of every place is worked out again','days',null,computing],['squeezes:«.5»}','How much closer an interlock leaves a loc that it pulls through its own root, as a share of the way to the closeness of a coil','share',[.1,1],assumption,'','makers of locs say that interlocked locs get a tight, dense base and are more slender than palm-rolled ones'],
 ['alike=«7»','Hair over which chance stays alike along a loc','mm',[3,20],assumption,'','about one turn of a coil'],['chunk=«64»','Days that are worked out at once','days',null,computing],
 ['few=«.02»','Share of its hairs that a loc needs to go on: what is thinner at the tip does not count as loc','share',[.01,.1],assumption,'','about a dozen hairs'],
 ['scalpArea=«650»','Scalp with hair on a head','cm²',[550,750],measured,'09'],['hookedPerMm=«.35»','Windings that a hook makes for each mm of hair it works in','1/mm',[.15,.8],derived,'05-T34, L07','so that a hooked loc has shrunk a bit after half a year and by 40 % of its hair after the first one'],
 ["'Comb coils',order:«.95»",'Order of a comb coil (1 = every hair beside the same neighbours)','share',[.8,1],assumption],["'Comb coils',order:.95,coil:«.69»",'Hair per mm of a comb coil above 1, as a share of the free coil','share',[.5,.9],derived,'photos of fresh starts'],
 ["twists',order:«.9»,coil:.377",'Order of two-strand twists','share',[.7,1],assumption],["twists',order:.9,coil:«.377»",'Length of two-strand twists, in the same way','share',[.25,.5],derived,'photos of fresh starts'],["coil:.377,path:«1.19»",'Hair that two strands which go round each other need at least for each mm along the twist','x',[1.1,1.3],assumption,'','a strand comes round again after three widths of the twist; read off photos'],["path:1.19,above:«.3»",'Share of the loose hair under a comb coil that two-strand twists have','share',[0,1],assumption],["pulled:1,steady:0,opens:«.2»",'How far water opens two-strand twists','share',[0,.6],assumption,'05-D17'],
 ["'Braids',order:«.95»",'Order of braids','share',[.8,1],assumption],["'Braids',order:.95,coil:«.22»",'Length of braids, in the same way','share',[.1,.35],derived,'photos of fresh starts'],["coil:.22,path:«1.1»",'The same for the three strands of a braid','x',[1.05,1.2],assumption,'','a strand comes back to its side after three and a half widths of the braid; photos of braids show a bump at the edge every 1 to 1.3 widths'],["path:1.1,pulled:1,steady:«.5»",'Share of the shortening in water that a braid keeps away','share',[.2,.9],assumption],
 ["'Palm rolled',order:«.8»",'Order of a palm rolled start','share',[.6,1],assumption],["'Palm rolled',order:.8,coil:«.44»",'Length of palm rolled starts, in the same way','share',[.3,.6],derived,'photos of fresh starts'],["coil:.44,above:«.3»",'Share of the loose hair under a comb coil that they have','share',[0,1],assumption],
 ["'Interlocked',order:«.8»",'Order of an interlocked start','share',[.5,1],assumption],["'Interlocked',order:.8,coil:«.19»",'Length of interlocked starts, in the same way','share',[.1,.35],derived,'photos of fresh starts'],["coil:.19,path:«1.19»",'The same for the strands of an interlocked start','x',null,same],["path:1.19,pulled:1,steady:«.8»",'Share of the shortening in water that an interlock keeps away','share',[.5,1],assumption],
 ["'Left alone',order:0,coil:«.88»",'Hair that is left alone stands a little straighter than one free coil','share',[.7,1],assumption],["'Finger coils',order:«.8»",'Order of finger coils','share',[.6,1],assumption],["'Finger coils',order:.8,coil:«.69»",'Length of finger coils: that of comb coils','share',null,same],["'Sponge coils',order:«.5»",'Order of sponge coils','share',[.2,.8],assumption],["'Sponge coils',order:.5,coil:«.8»",'Length of sponge coils','share',[.6,1],assumption],
 ["'Backcombed',order:0,mm:()=>1/«.75»",'Length that is left of combed hair after backcombing','share',[.7,.8],professional,'05-L01'],["perMm:«.05»",'Windings that backcombing makes for each mm of hair','1/mm',[.02,.15],derived,'05-L02, L04, L06','so that it goes on shrinking for months'],["'Crocheted',order:0,mm:()=>1/«.85»",'Length that is left of straightened hair after a hook','share',[.8,.9],professional,'05-L03'],
 ["'Palm roll',order:«.9»",'Order of new growth after a palm roll','share',[.7,1],assumption],["'Palm roll',order:.9,coil:«.19»",'Length of rolled new growth, in the same way','share',[.1,.35],assumption,'','read off photos of fresh retwists'],["coil:.19,steady:0,opens:1,reach:«25»",'Loc below the new growth that is rolled with it','mm',[10,40],professional,'06-P03'],["reach:25,comb:«.3»,round:.3}",'Combings that a palm roll equals for the loose hair','',[.1,1],assumption],["reach:25,comb:.3,round:«.3»",'Share of its flatness that a soft loc keeps when it is rolled','share',[0,.7],assumption],
 ["'Comb twist',order:«.9»",'Order of new growth after a comb twist','share',[.7,1],assumption],["'Comb twist',order:.9,coil:«.25»",'Length of comb twisted new growth','share',[.1,.4],assumption],["order:.9,coil:.25,steady:0,opens:1,reach:«25»,comb:1",'the same reach as for a palm roll','mm',null,same],["comb:1,round:«.6»",'Share of its flatness that it keeps','share',[.3,1],assumption],
 ["'Interlock',order:«.9»",'Order of interlocked new growth','share',[.6,1],assumption],["'Interlock',order:.9,coil:«.126»",'Length of interlocked new growth','share',[.05,.25],assumption],["coil:.126,path:«1.19»",'The same for interlocked new growth','x',null,same],["path:1.19,steady:«.8»",'Share of the shortening in water that it keeps away','share',null,same],["reach:0,comb:«.5»",'Combings that an interlock equals for the loose hair','',[.1,1],assumption],
 ["'Finger twist',order:«.9»",'Order of finger twisted new growth: that of a comb twist','share',null,same],["'Finger twist',order:.9,coil:«.25»",'the same for its length','share',null,same],["'Finger twist',order:.9,coil:.25,steady:0,opens:1,reach:«25»",'the same for its reach','mm',null,same],["reach:25,comb:«.3»,round:.6",'the same for how it combs as for a palm roll','',null,same],["reach:25,comb:.3,round:«.6»",'the same for its flatness','share',null,same],
 ['halfRound=«.5»','A loc cut through its middle is half as thick as wide','',null,maths],['gelOf=(grams,density,mm=«40»)','Hair of each strand that gets the gel of a retwist','mm',[10,80],assumption],['(p.grams*mm/«40»)','the same: for it the grams of a retwist are meant, longer hair needs more','mm',null,same],
 ['interlocking={perPass:«2.4»','Loose hair that one pass of an interlock takes up','mm',[1,5],derived,'06-I01, I02, D03, I06, I12','4 passes for five weeks of growth, 6 for seven'],['slack:«3.2»','Hair that stays loose under an interlock','mm',[1,8],derived,'06-I06, I12'],['split:[«.5»','How far a root splits when every pass goes the same way','share',[.2,1],assumption,'06-I05'],['split:[.5,«.05»','the same with two ways by turns','share',[0,.2],assumption],['.05,«.03»]','the same with four ways','share',[0,.15],assumption],
 ['{turns=«5»,gel=0','Turns of a usual palm roll','',[3,10],assumption],['turns===«5»&&clips','the same','',null,same],['exp(-«2.5»)','Order grows with the turns like 1 - e^(-turns / 2): its value at five','',null,maths],['(clips?1:«.8»)','Share of its order that a roll keeps when nothing holds it while it dries','share',[.4,1],assumption],
 ['max(«1e-6»,r.order*share)','Order that counts as some order','',null,computing],['strokeSize=«11»','Numbers that describe one kind of stroke','',null,computing],['mostStrokes=«8»','Kinds of strokes on one day at most','',null,computing],['dayStart=«12»','Numbers that describe one day, before its strokes','',null,computing],['wayAt=«140»','Place in a list','',null,computing],['wayRoom=«12»','Size of a list','',null,computing],
 ['(wide?wide[k]:«98»)','Wide side of the section of a usual hair','µm',[80,115],measured,'01-F; 04-FIB'],['(thin?thin[k]:«58»)','Its narrow side','µm',[45,72],measured,'01-F; 04-FIB'],['max(«1.02»,1/values','Hair is never quite straight: least hair per mm','',[1,1.1],assumption],['now.size,«64»)','Size of a list','',null,computing],
 ['oilWeekly??0)/«7»*','Days in a week','days',null,unit],['scalpArea/«1.3e-3»/products','Density of hair','g/mm³',null,same],['fill(-«1e18»)','Stands for "never cut"','',null,computing],['starts[«5»]?-Infini','Number of a start: hair left alone','',null,computing],['<=-above+«1e-9»','Rounding','',null,computing],['first[k]+«1e-9»?1:0','Rounding','',null,computing],
 ['forEach((l,i)=>{if(i<«5»)this.#ow','Number of lists','',null,computing],['this.#own[«5»]=own[5].slice()','Number of a list','',null,computing],['this.#own[5]=own[«5»].slice()','the same','',null,computing],['goneRoom=max(«64»,n+1)','Size of a list','',null,computing],['...own,old[«5»].slice()','Number of a list','',null,computing],
 ['n=own[«5»].length/','Number of a list','',null,computing],['for(let i=0;i<«5»;i++)this','Number of lists','',null,computing],['this.#there(«5»,4*sides','Number of a list','',null,computing],['this.#there(«6»,cells.le','Number of a list','',null,computing],['x.where(«9»),own[5]','Number of a list','',null,computing],['x.where(9),own[«5»].length)','Number of a list','',null,computing],['.length).set(own[«5»])','Number of a list','',null,computing],['own.slice(0,«5»).map','Number of lists','',null,computing],['this.#there(«7»,chunk+2)','Number of a list','',null,computing],['this.#there(«8»,chunk*da','Number of a list','',null,computing],['if(i<«5»)l.set(th','Number of lists','',null,computing],
])
of('loc.js',[['bundleWet/max(«1e-9»,L','Rounding','',null,computing],['(L.soft*«.1»*young','Pressure against which a stroke is measured: a tenth of the stiffness of hair, times `soft`','',null,unit],['humidity??«50»);if(byHa','Humidity of a usual day','%',null,unit],['humidity??«50»;return','the same','%',null,same],['max(1e-3,«1.3e-3»*mm3)','Density of hair','g/mm³',null,same],['[wide?.[k]??«98»,thin','Wide side of the section of a usual hair','µm',null,same],['thin?.[k]??«58»]:[','Its narrow side','µm',null,same]])
all('loc.js','Place or size of a list, or bits of a number that holds several',computing,[')});this.#own[«5»]=new',"?1:0;d[q+«5»]=s.wet?1:0;d","?1:0;d[q+«6»]=wearOf(s)",'wearOf(s);d[q+«7»]=s.g','?1:0;d[q+«8»]=bendOf(s)','**2;d[q+«9»]=s.from','+n+this.count+«64»;if(need','way!==«5»)this.#s[more','if(r===4||r===«5»){if(r===4)','this.#there(«11»,this.siz',"in aside().');return this.#own[«5»]",'words*j]&«0xffffff»)+2]++','words*j]&«0xffffff»)+1]++','{a:a&«0xffffff»,b:w','kinds[a>>>«24»&3]','(a>>>«26»&31)-1','(a>>>26&«31»)-1','knot:a>>>«31»>0','((of[j]>>>«24»&3)!==2)'])
all('loc.js','Rounding, or a number that stands for "never", "nothing" or "any"',computing,['this.hairs[i]>«.5»?max(0,mi','floor(x/piece+«1e-12»)-this.#s','/100/max(«1e-3»,1.3e-3','rip(x,grip=-«1e300»){','off.grip??-«1e300»)','reach:«1e9»,comb:1','&&open>«.5»)this.sty','this.pieceAt(to-«1e-9»)','strength(grip=-«1e300»){','whole:true,grip:-«1e300»,was','return r>=«1e300»?Infinity','(!(this.hairs[i]>«.5»)||part','free:1/max(«1e-9»,this.hol'])
of('acts.js',[
 ['const soaked=«10»','Minutes of moderate rain that wet hair for the most part','min',[3,30],derived,'','40 g of water on a head'],['const fresh=«40»','Loc that "the new growth" means in an event','mm',null,unit],['fresh=40,ends=«50»','Hair that "the ends" means in an event','mm',null,unit],
 ['exp(-«3»*grams/full)','The usual amount of a product gives 95 % of its effect','',[1,6],assumption],['(«1.1»-l.contour[i])*share','Hair per mm of hair that was drawn straight while it dried','',[1,1.3],assumption],['(l.contour[i]>«1.1»?1:0)','the same','',null,same],
 ['minutes/«60»/hours','Minutes in an hour','',null,unit],['t=e.minutes/«30»;l.act','Minutes of a usual deep cleaning','min',[10,60],assumption],['residue[i]*=pow(«.2»,t)','Old product that a deep cleaning leaves','share',[.05,.6],assumption],['lint[i]*=pow(«.5»,t)','Lint that it leaves','share',[.2,.9],assumption],['mould[i]*=pow(«.1»,t)','Mould that it leaves','share',[0,.5],assumption],
 ['hours=e.minutes/«60»;l.act','Minutes in an hour','',null,unit],['l.oil[i]=-«.8»','Salt makes hair as rough as so much of the effect of grease makes it smooth','share',[.2,2],assumption],['stretch(l,«.8»);treat','Share of its coil that a hot iron takes out of loose hair until it gets wet','share',[.4,1],assumption],
 ['e.hours/«24»)','Hours in a day','',null,unit],['rubs=«60»*e.hours','Small moves an hour under a band','1/h',null,same],['max(0,«.4»-l.flat[j])','How flat a band presses a loc in the end','share',[.1,.7],assumption],['exp(-e.hours/«48»)','Hours after which 63 % of that is reached','h',[10,200],assumption],
 ['opened),«20»,slide.da','Pull of a hand that combs a loc out','N',[5,40],assumption],['e.grams/«1.3e-3»','Density of hair','g/mm³',null,same],['??-«1e9»:l.placeF','Stands for "nowhere"','',null,computing],
 ['const tipMm=«15»','Loc that counts as its tip when somebody closes it','mm',[5,40],assumption],['const opened=«8»','Loc that is combed out in a minute','mm',[2,20],professional,'08-E01 to E05','a quarter of an hour to two hours for a loc'],['const caught=«.02»','Hairs of the next loc that a hook catches by mistake, for each pass and loose hair','',[.002,.1],assumption,'06-J20'],
 ['hookedLoops=«.01»','Loops that a hook draws through another loc for each mm of hair','1/mm',[.003,.03],assumption,'06-J14'],['export const hooked=«1»','Windings that it makes for each loose part of a hair','',[.3,3],assumption],['const beadRubs=«200»','Rubs of a bead over the same place in a day','',[10,2000],assumption],['trims=«6»','How often scissors go along a loc at the most','',null,computing],['t.mm)>e.mm*(1+«1e-6»)','Rounding','',null,computing],['const stub=«1»','What is left of a hair that a fungus breaks','mm',[.2,3],assumption],
 ['l.cut(«3»,{keeps:false})','Loc that burns away when its end is closed with a flame','mm',[1,10],assumption],['treat(l,{...heated(«230»,5)','Heat of the flame on the hair behind it','°C',[180,300],assumption],['treat(l,{...heated(230,«5»)','How long','s',[1,15],assumption],['l.residue[i]+=«.5»;','Gum, glue or paint against the weight of the hair it sticks to','share',[.1,2],assumption],['l.rough[i]*=«3»','How much rougher it makes that hair','x',[1.5,10],assumption],
 ['left(k)+«1e-6»),left','Rounding','',null,computing],['hairs[i]>«.5»&&bears','Is there any hair','',null,computing],['strokes:washing(v,{minutes:«3»})','Minutes of squeezing in a deep cleaning','min',null,same],['const passes=«1»','Passes of a hook through each mm of a loose end, until the end of a loc is round','1/mm',[.3,3],assumption]
])
of('added.js',[
 ["'Straight human hair',wide:«75»",'Wide side of straight human hair for extensions','µm',[60,100],assumption],["wide:75,thin:«65»",'Its narrow side','µm',[45,85],assumption],["with grip',wide:«80»",'Wide side of synthetic hair','µm',[60,115],measured,'a patent on fibres for artificial hair'],["with grip',wide:80,thin:«50»",'Its narrow side','µm',[20,80],measured,'the same patent'],["thin:50,curled:0,rough:«1.3»",'Friction of synthetic hair with grip against hair','x',[1,2],assumption],["'Smooth synthetic hair',wide:«80»",'the same for smooth synthetic hair','µm',null,same],["'Smooth synthetic hair',wide:80,thin:«50»",'the same','µm',null,same],["thin:50,curled:0,rough:«.7»",'Friction of smooth synthetic hair against hair','x',[.3,1],assumption],
 ["'With a hook',start:«9»",'Number of a start','',null,computing],
 ['ripe={coil:«.8»','Length of a finished loc: its coil against the free coil','share',[.6,1],derived,'locs of this engine after two years'],['order:«.02»,perMm','Its order','share',[0,.1],derived,'locs of this engine after two years'],['perMm:«.25»,start','Its windings for each mm of hair','1/mm',[.15,.4],derived,'locs of this engine after two years'],['perMm:.25,start:«5»','Number of a start','',null,computing],
 ['const leave=«13»','Loc beside the skin that is left alone when hair is added','mm',[5,30],professional,'a page on loc extensions'],['const least=«5»','Shortest loc on which hair can be worked in','mm',[3,20],assumption],['const straight=«1.02»','Hair per mm of straight hair in its own shape','',[1,1.1],assumption],['const uneven=«12»','How far the lower ends of added hair are apart','mm',[2,40],assumption],['middle=[«.4»,.8]','Part of a loc whose width added hair gets, from the tip on: from here','share',[.2,.6],assumption],['middle=[.4,«.8»]','to here','share',[.6,.95],assumption],
 ['const joint=«.5»','Share of the added hair that lies beside the very end of a loc in any case','share',[.2,1],assumption],['const look=«5»','Half of the stretch in which a thin place is looked for','mm',[3,15],assumption],['waist=«.9»','Width against its surroundings at which a place counts as thin','share',[.7,.97],assumption],['grasp=[«10»,20]','How far the hair of a repair goes on beside the thin place, at least','mm',[3,30],assumption],['grasp=[10,«20»]','and at most','mm',[10,60],assumption],
 ['(.3+«.7»*u(4))','Hairs of a bundle begin at any part of their length','',null,computing],['e.hairMm*(«.3»+.7','the same: at least this part','share',[.1,.6],assumption],['e.hairMm*(«.7»+.6','Hairs of a bundle are not all equally long: the shortest','share',[.4,1],assumption],['(.7+«.6»*u(i))','and the longest so much longer','share',[0,1],assumption],['const shortest=«20»','No added hair is shorter','mm',[5,50],assumption]
])
all('added.js','Counting, rounding, or where a mean is taken',computing,['outside+«32768»*floor','floor(«1e5»*draw','goneRoom=hairs+«64»','(u(j,0)-«.5»)*plan','(u(j,1)-«.5»)*plan','area:PI/4*wide*thin/«1e6»,straight','hairOf(0)[1])/«1e6»','there.find(p=>p.n>=j+«.5»)','let i=«5»;x>bottom','x>bottom+«1e-6»;i++','low+«.15»*(end-low),low','low+«.85»*(end-low)','sides=[a>«5»?from','from(a-«15»,a):0','b<long-«5»?from','from(b,b+«15»)','area=PI/4*wide*thin/«1e6»,first','missing.filter(p=>p.n>=j+«.5»)','there=l.hairs[i]>«.5»'])
of('areas.js',[
 ['const reach=«.32»','Way over the head over which one place passes into the next','rad',[.15,.6],assumption],['around=«4»','How often the waves of shorter and longer places go round the head at most','',[2,8],assumption],['const waves=«12»','Waves they are made of','',null,computing],['rise(g*sqrt(2/waves),-«1.6»,1.6)','Those waves are cut off beyond so many standard deviations','',[1,2.5],assumption],['-1.6,«1.6»)','the same','',null,same],["max(«.2»,sum('den",'No place has less than this share of the mean hair','share',[0,.5],assumption],
 ['v.fallDays/«30.4375»;return','Days in a month','days',null,unit],['max(«.25»*v.restMo','Shortest rest of a hair without the days until it falls, as a share','share',[.1,.5],assumption],['exp(-«.5»*(far','Half of a square','',null,maths],['known.size>«200»','Results that are kept','',null,computing]
])
all('areas.js','Where a named place of the head lies on its map, read off the head of the simulator [rad]',assumption,["['front',0,-«.95»]","['front',«.55»,-.9]","['front',.55,-«.9»]","['temple',«1.02»,-.72]","['temple',1.02,-«.72»]","['side',«1.2»,.3]","['side',1.2,«.3»]","['crown',0,«.35»]","['crown',«.5»,.45]","['crown',.5,«.45»]","['back',0,«1.35»]","['back',«.7»,1.3]","['back',.7,«1.3»]","['nape',0,«2.05»]","['nape',«.6»,2]"])
of('care.js',[['clipped=«17»','Days between two cuts of hair that is kept short','days',[14,21],professional,'05-U04','a barber visit every two to three weeks'],['ceil(«7»*e.weeks/','Days in a week','days',null,unit],['fungusDays=«14»','Days between two times at which a fungus breaks hairs','days',[3,30],assumption]])
of('clock.js',[
 ['month=«30.4375»','Days in a month','days',null,unit],['year=«365.25»','Days in a year','days',null,unit],['shrinkDays=«16»','Days in which the root shrinks after a hair has stopped growing','days',[14,21],measured,'01-B03, C02'],['max(«.25»*rest,res','Shortest rest of a hair without the days until it falls, as a share','share',null,same],
 ['(1-«.03»*rise(age','Hair grows so much slower after 26','share',[0,.06],measured,'01-A16'],['rise(age,«22»,30))/(1','Age at which that begins','years',null,derived,'01-A16'],['rise(age,22,«30»))/(1','and at which it is over','years',null,derived,'01-A16'],
 ['/(1-«.03»)*(1-this','the same at the age of 30, for which the speed is given','share',null,same],['max(0,age-«50»))}','Age after which hair grows slower year by year','years',[40,60],assumption],
 ['greying=«35»','Years from the first white hair of a head to the day on which all its new hair is white','years',[20,60],assumption,'08-H02','with 35 years 13 % of people are half white at 50, a survey found 6 to 23 %'],['?1:«1.1»)*exp(s*bell','White hair grows so much faster','x',[1.05,1.15],measured,'01-A33'],
 ['months/(«.95»*wait)','Share of the rests that are over within four months','share',[.85,1],derived,'01-I07'],['day+«14»+14*after','Days until hair begins to come off under a strong medicine','days',[7,21],measured,'dermnetnz.org, anagen effluvium'],['day+14+«14»*after','and until all of it has','days',[7,21],measured,'dermnetnz.org, anagen effluvium'],['until:day+«7»*e.weeks','Days in a week','days',null,unit],['month*(1+«2»*after(k,.5))','Months until new hair is seen after its end: 1 to 3','months',[1,4],assumption],['after(k,«.5»))}:e.kin','A second draw for the same hole','',null,computing],['e.backMonths*(«.5»+after','Bald places fill up between half and one and a half of the time that was asked for','share',[0,1],assumption],['e.backMonths*(.5+after(k,«.5»))','A second draw for the same hole','',null,computing],
 ['exp(log(«92»)+','Days until a hole from which a hair was pulled shows a new one, middle','days',[60,130],measured,'05-95 of the scalp notes'],['log(92)+«.26»*bell','How much holes differ in that (standard deviation of the logarithm)','',[.1,.5],measured,'05-95 of the scalp notes'],
 ['min(shrinkDays,«.5»*(','A very short rest is half shrinking of the root','share',[.2,.8],assumption],['summer-«180»)/year):t','Middle of the year','days',null,unit]
])
all('clock.js','Counting, rounding, or where a mean is taken',computing,['never=2**«31»-1','let a=0,b=1;for(let i=0;i<«40»;i++)','Float64Array(«1024»)','this.rate(k+«.5»)','this.ready[k]=min(-«1e-3»,','this.stops[k]*«.1»)','const goal=this.#season(from)+span;let t=from+span\n  for(let i=0;i<«12»;i++)','t=from+span\n  for(let i=0;i<12;i++){const f=this.#season(t)-goal;if(abs(f)<«1e-9»)','t=from+span\n  for(let i=0;i<12;i++){const f=this.#season(t)-goal;if(abs(f)<1e-9)break;t-=f/(1+a*cos(2*PI*(t+this.rates.summer-«180»)','let t=-age;for(let i=0;i<«12»;i++)','let t=-age;for(let i=0;i<12;i++){const f=this.#season(t)-goal;if(abs(f)<«1e-9»)','let t=-age;for(let i=0;i<12;i++){const f=this.#season(t)-goal;if(abs(f)<1e-9)break;t-=f/(1+a*cos(2*PI*(t+this.rates.summer-«180»)'])
of('fibre.js',[
 ['v.curlSpread*(«.9»*bell(','Share of the spread between curls that stays with the hole when a new hair grows there','share',[.5,1],assumption],['+«.4358898943540674»*bell','Root of one less the square of .9','',null,maths],
 ['export const alike=«8»','Hair over which the curl stays alike','mm',[4,20],assumption,'02-COI-036','measured: at least 4'],['turnover=«.6»','Hair on which the coil turns over to the other hand','mm',[.3,1],assumption,'02-COI-019'],['who,generation)<«.5»?1:-1','Hairs that begin to the left','share',[.4,.6],assumption,'02-COI-016','measured: 55 % of 31 twists turned one way'],
 ['(«.4»+.6*rise(m','Thickness of a new hair at its tip against its full one','share',[.1,.7],assumption,'','nobody measured the first centimetre'],['(.4+«.6»*rise(m','One less that','share',null,same],['max(«1e-6»,v.newHairMm)','Rounding','',null,computing]
])
all('fibre.js','Means of two neighbours, exact turns and rounding',computing,['K=«.5»*(k[j-1]','U=«.5»*(t[j-1]','if(w>«1e-9»){','X+p*(ux+«.5»*','Y+p*(uy+«.5»*','Z+p*(uz+«.5»*','chord=w>«1e-6»?1','(K*step)*(K*step)/«24»:1'])
of('loose.js',[['exp(«.4»*scalp.hairSpread','Half of the four fifths of the spread that width and thickness of a hair have in common','',null,derived],['left(k)+«1e-6»))this','Rounding','',null,computing]])
of('newparts.js',[['start:«5»,retwistEvery','Number of a start','',null,computing]])
all('regroup.js','Rounding, room in lists and the parts of a packed number',computing,['cutAt:-«1e18»,gen','abs(r)/2+«1e-9»&&','s/2+«1e-9»,far','for(let n=0;n<«9»&&','max(«64»,fallen+1)','a<root-«1e-12»;','floor(a/piece+«1e-12»),b','h*«4294967296»+x','w=p.own[«5»],places','hair=a&«0xffffff»','side=a>>>«26»&31','a>>>26&«31»,place','if(other>«31»||','a&«0x83000000»)|to','other<<«26»)>>>0','floor(x/piece+«1e-12»)-from','(a>>>«24»&3)===2'])
of('parting.js',[['const fewest=«.25»','Least share of its piece of scalp that a loc keeps when it moves to a part of its own','share',[.1,.5],assumption]])
all('parting.js','Letters, rounding and room in lists',computing,['n<«26»?String','fromCharCode(«97»+n):','floor(n/«26»)','fromCharCode(«97»+n%26','97+n%«26»)','imul(n,«33»)','x.part>«1e-6»','known.size>=«32»','<«1e-9»)'])
of('bending.js',[['hairGrams=«1.3e-3»','Density of hair','g/mm³',[1.3e-3,1.32e-3],measured,'07-W15'],['export const felt=«.01»','Stiffness of a felted loc: its own against that of hair, at a packing of 1 (it goes with the cube of the packing)','share',[.0035,.0153],assumption,'04-FEL-025','that it goes with the cube is measured for fibre wads; the range is that of four needled mats of polypropylene (Alirezazadeh and others 2018), nobody has measured a loc'],['twisting=«.74»','Twisting against bending stiffness of a hair of this flat shape','',[.5,1.1],derived]])
of('search.js',[
 ['within:()=>«.5»,line','How far the width of a loc may lie beside the wanted one','mm',null,assumption,'','8 mm with half a millimetre to both sides is what the search is tested with'],
 ['within:x=>max(«5»,.05*x)','The same for the length: at least','mm',[1,20],assumption],['max(5,«.05»*x)','or this share of it','share',[.01,.2],assumption],
 ['x=>max(«.5»,.1*x)','The same for frizz: at least','mm/mm',[.1,2],assumption],['max(.5,«.1»*x)','or this share of it','share',[.02,.3],assumption],
 ['farthest={one:«3.5»','A person who would have to lie farther out than this in one value does not exist','spreads',[2.5,5],assumption,'','a bell leaves one in 2,000 people beyond it'],['all:«5»}','The same for all values together','spreads',[4,7],assumption,'','one in three million for a single bell'],
 ['span=[«90»,3650]','A head whose age may be anything is at least so old','days',[1,180],assumption],['span=[90,«3650»]','and at most so old','days',[1800,7300],assumption],
 ["thick={'scalp.hairWide':«.12»",'Spread of the wide side of the hair between people','ln',null,same,'','as in lab/scalp/evidence.js'],["'scalp.hairThin':«.12»}",'the same for the thin side','ln',null,same],
])
within('search.js',[
 ["key:'width'",'export const farthest',12,'What the form offers first, and how far its sliders go',computing],
 ['export const crowd','/** What is wanted, checked',4,'People, locs and days that are looked at',computing],
 ['const right=(w,x)','',67,'Rounding, steps of the calculation, how closely days are looked through',computing],
])
of('beads.js',[
 ['const brass=«8.5e-3»','Density of brass','g/mm³',[8.4e-3,8.7e-3],measured,'','tables of materials'],['const walls=[«1»,3]','Wall of a light cuff','mm',[.3,2],assumption],['walls=[1,«3»]','and of a heavy one','mm',[2,5],assumption],['longest=«10»','Greatest length of one cuff','mm',[4,25],assumption],
 ['between=«3»','Way between two cuffs, so that the loc can bend there','mm',[0,20],assumption],['pressed=«.95»','Inside of a cuff against the loc that it sits on','share',[.6,1],assumption]
])
within('beads.js',[['','',1,'Rounding',computing]])
of('shape.js',[
 ['windowMm=«45»,change','Hair over which one piece of a solved block is used in the picture','mm',[20,100],assumption],['change=«6»','Hair on which it changes over to the next','mm',[2,15],assumption],
 ['freely=«.004»','Packing up to which a hair lies in its own free coil','share',[.001,.01],assumption],['densely=«.015»','Packing from which it lies as in the solved blocks','share',[.008,.03],assumption],['longestTurn=«12»','Hair over which its length is made right at once','mm',null,computing],['rootZone=«6»','Hair from the skin on whose points are spread evenly','mm',null,computing],
 ['const placed2=«2»','Holds after which new growth has its place in the loc','',[1,4],assumption],['const lean=«1»','How far a pelt that nobody gathers leans in for each mm of height','mm',[.5,2],assumption],['gathers={drawn:«.6»','Hair that nobody gathered has left its place above its own hole when its loc is so much narrower than loose hair','share',[.4,.8],assumption],['own:«.95»,short','and stays there as long as it is no narrower than that','share',[.85,1],assumption],['short:«1»','Hair stays there when it is no longer than so many ways to the middle of its section','',[.7,1.5],assumption],['long:«3»}','and goes wherever its loc takes it from so many ways on','',[2,5],assumption],['const ridge=«.25»','How much of a ridge every loc is in hair that grew together','share',[.1,.5],assumption],
 ['edge={round:«.3»','Hair far from its loc leaves such a sheet so much lower','share',[.1,.6],assumption],['ragged:«.4»','The lowest tuft leaves it so much lower','share',[.1,.7],assumption],['tuft:«2.5»}','Size of those tufts','mm',[1.5,5],assumption],['const windRise=«.15»','Rise of a loose root end that goes round hair of a neighbour: loc per mm of hair','',[.05,.4],assumption],['const turnRound=«3»','Hair on which a coil turns the other way','mm',[1,6],assumption],
 ['tufts={mm:«2.2»','Size of a tuft of loose hair','mm',[1.5,3.5],assumption,'','read off photos'],['apart:«.12»','How far the hairs of a tuft differ in the turn of their coil','turns',[.02,.3],assumption],['same:«.85»','Hairs of a tuft that turn the same way round','share',[.6,1],assumption],['lean:«.55»}','How far they have gone to the middle of the tuft half way to the loc','share',[.2,.8],assumption],
 ['swirls={calm:«1.15»','Hair per mm of way of combed hair under a coil','',[1.05,1.5],assumption],['most:«4»}','How far such hair goes round the foot of the loc at most','rad',[2,8],assumption,'','read off photos'],
 ['strands:3,out:«.6»','A braid: how far from the middle its strands run','share',null,derived,'','geometry'],['out:.6,thick:«.4»','and how thick they are','share',null,derived,'','geometry'],
 ['ridges:[[«7»,.045]','Tufts round a turned bundle','',[4,12],derived,'','from lines on coils in photos'],['ridges:[[7,«.045»]','their height against the half width','share',[.02,.1],assumption],['[4,«.035»]','a second set of tufts: height','share',[.01,.08],assumption],['[«11»,.025]','a third set: how many','',[8,16],assumption],['[11,«.025»]','its height','share',[.01,.06],assumption],['waves:«.03»','Length of a hair on a turned bundle that is left for small waves','share',[.005,.1],assumption],['wander:«.5»','How far a hair moves to each side in the bundle, against its half width','share',[.1,1],assumption,'','that fibres in yarn do it: Hearle, Gupta and Merchant 1965'],['wanderMm:«13»','over so much hair','mm',[5,40],assumption],['room:«1.1»}','A hair in a turned bundle stays within so much of its half width','x',[1,1.3],assumption],
 ['ends={most:«10»','Longest free end of a hair at the surface of a loc','mm',[4,20],assumption],['open:«.65»','How much less dense a loc is where many hairs end','share',[.2,.9],assumption],['opens:«1.2»,shows','A twist opens at its free end over so many of its widths','',[.5,3],assumption],
 ['holds:«.1»,open','Places on a free hair where the hairs around it hold it by chance','1/mm',[.03,.3],assumption,'','on top come the tangles, each of which the engine knows, and the grip of a twist'],['shows:«1.5»','Free end from which on a hair stands off the loc','mm',[.5,4],assumption],['turns:«3»','Hair over which an end turns round that something holds beyond the end of the loc','mm',[1,8],assumption],['off:«2.5»,straight','How steeply the steepest free ends leave a loc: mm across for each mm along it','',[.5,5],assumption],['straight:«.5»}','The same for ends that have no coil: their neighbours push them aside','',[0,1],assumption],
 ['over+«.45»*(mm-over)','Most of a hair that can hang free','share',[.2,.8],assumption],['>«.3»+.6*draw','Free ends show from so far out in the cut of a loc','share',[0,.6],assumption],['>.3+«.6»*draw','up to so much further out, by chance','share',[.2,1],assumption],
 ['const waves=«.2»','Hair without any curl still lies in waves beside the others: its curl against that of the head','share',[.02,.5],assumption],['straightest=«.03»','the same for its free end','share',[0,.2],assumption],['const fills=«1.4»','A strand of a rope fills the room beside it up to so many of its own half widths','x',[1,1.8],assumption],['const snug=«.96»','Share of the room in a cuff that the hair fills','share',[.7,1],assumption],['runsOut=«1.2»','How fast the hair beside a cuff gets wide again: mm across for each mm along the loc','',[.3,4],assumption],
 ['holds[held]<«.1»&&','Fewer windings than that per mm: loose hair under the loc','1/mm',[.03,.3],assumption],['ord[held]<«.5»)held--','and less order than that','share',[.2,.8],assumption],['max(above,«.35»*base)','A loc begins at least so many half widths of its root above the skin','share',[.1,.8],assumption],['const near=«.4»*wide[held]','Combed hair goes round a loc as far in as this share of its width','share',[.2,.5],assumption],['high+«1.5»*most/lean','Above the hair that stands for itself everything has gone to the loc over so many of its distances','',[1,3],assumption],['keep+«1.5»*S.far[k]/lean','the same for one hair','',null,same],['end-«.6»*S.far[k]','and it begins to go so many of them lower','',[.3,1],assumption],
 ['w.out*w.out*«5»/8+','Mean way of the strands of a braid','',null,maths],['w.out*w.out*5/«8»+','the same','',null,maths],['(x+1e4)/«11»,a','Hair over which a hair leaves the twist and comes back to it','mm',[5,30],assumption],['-«.08»,.08)','How suddenly','share',[.02,.2],assumption],['-.08,«.08»)','the same','',null,same],
 ['max(0,«1.06»*chord/speed','Hair between skin and loc is at least so much longer than the straight way','x',[1.01,1.3],assumption],['a<from?1:amp*min(1,(a-from)/«2.5»)','Hair over the skin on which its coil begins','mm',[1,5],assumption],['max(«18»,4*abs(turn)','After its loc has changed a hair goes back to its old place over at least so much hair','mm',[10,40],assumption],
 ['const room=«.06»+w','Half of the thickness of a hair: as far its middle line stays over the skin','mm',null,derived],['(i||!standing))clear(i,«.06»)','the same','mm',null,same],['clear(e+i,«.06»)','the same','mm',null,same],['places[i]<=12;i++)clear(i,«.06»)','the same','mm',null,same],
 ['root=loc.rootOf(k),mm=loc.lengthOf(k);if(root-tip<«.3»)continue','Shorter hair is not drawn','mm',null,computing],['!want(f.k)||!(f.root-f.tip>«.5»)','Shorter pieces of fallen hair are not drawn','mm',null,computing],['speed=mm/(root-tip);if(root-tip<«.3»)continue','nor looked at by scissors','mm',null,same],['{if(!(f.root-f.tip>«.5»))return;const','the same','mm',null,same]
])
within('shape.js',[
 ['const outside=','const swirlOf=',9,'Places in a honeycomb, and the length of a way round the foot of a loc',maths],
 ['const ridges=turnedBy','return S.s[j+1]+(S.s[j]',29,'Form of a loc and of its root in the picture: means over neighbours, limits, rounding',computing],
 ['const pitch=(w,R','const windowOf=q',43,'Ways of the strands, place on a middle line, rotations, rounding',maths],
 ['((q+.5)*windowMm','coilX=new Float32Array(1024)',18,'Reading of the solved hairs between their points (Catmull and Rom), choice of a block, rounding',maths],
 ['const key=(a+512)','const A=new Float64Array(12)',28,'Coil, tuft and place of a hair in its strand: numbers of cells, half turns, limits, rounding',computing],
 ['const clear=(i,least)','middle[3*i+5]=z}',16,'Points of a hair are brought to equal distances: how often, how exactly, lists',computing],
 ['const a=max(0,i-H)','export const fallenHair',69,'The free way between skin and loc as one smooth curve (Hermite), frames along it, limits, rounding',maths]
])
of('days.c',[
 ['static const number piece=«2»;','Length of a piece of a loc in the program','mm of hair',null,computing],
 ['open*(1-o)<«.5»&&(below','How open and out of order a piece is from which on a retwist sets its hair in order','share',[.2,.8],assumption],
 ['S[CATCHES]*mm/«50»*power(-strongAt(k,pieceOf((root','Length over which the catches of a comb were counted','mm',null,unit],['S[CATCHES]/«50»*power(-strongAt(k,pieceOf((to+tip','the same','mm',null,same],
 ['__builtin_sqrt(«700»/h),outer','Hairs of a usual loc, for which the share at the outside holds; thinner locs have more outside','',null,unit],
 ['way=far>«.01»?most(0,least(','Rounding','',null,computing],['(mess[i]+«.02»),stay','Order that is missing even in a perfect twist, as far as rubbing it goes','share',[.005,.06],assumption],
 ['number swings=«50»;','Longest loose end that still goes round its neighbours','mm',[25,100],assumption],['if(grip>«.02»)','Rounding','',null,computing],
 ['{number t=worn-«.5»;t=t<0','Hairs of one place break between half and one and a half times the wear at which the middle one does','share',[.1,.8],assumption],
 ['bleach=power(-«1.5»*day[SUN])','How much faster the sun takes the colour than the strength','x',[1,4],assumption],
 ['enum {QUARTER=«91»,GRASP','Days after which the strongest pull is looked at','days',null,computing],['GRASP=«15»}','Loc that a hand takes hold of','mm',[5,40],assumption],['FEWROOTS=«4»}','With a hair in less than one of so many holes, the loc is asked every day whether its roots still bear it','holes',null,computing],['enum {SETTLED=«110»,WEEK','Growth after which a piece changes slowly and is looked at once a week','mm',null,computing],['WEEK=«7»}','Days in a week','days',null,unit],
 ['past=«24»*(since-1)','Hours in a day','h',null,unit],['(«1.2732395447351628»/piece)','4 / pi','',null,maths],['/packing[i])/«8»,h=before','Width of the loc for which the drying times hold','mm',null,unit],['least(1,h/«7.5»));day','Hours asleep','h',null,same],['(h-«7.5»)/15.5','the same','h',null,same],['(h-7.5)/«15.5»','Hours of a day without the night','h',null,unit],['bed/«16»*least(1','Hours awake','h',null,unit],['if(t>«24»)mould','Hours that a loc may stay damp before mould begins to grow in it','h',[12,72],assumption,'','professional: a loc that stays damp for more than a day begins to smell'],['(t-«24»)/24;','the same','h',null,same],['(t-24)/«24»;','Hours in a day','h',null,unit],
 ['weighs[i]=«9.81»*','Gravity','m/s²',null,unit],['9.81*«.0013»*1.77','Density of hair','g/mm³',null,same],['.0013*«1.7724538509055159»*','Square root of pi','',null,maths],
 ['since<«8»?S[DAMP]:0','Days after which a wash is forgotten','days',null,computing],['gel[i]*=1-«.95»*soaked','Gel that water takes out','share',[.7,1],derived,'FRI-092','a water set is lost completely in water'],
 ['(«.7853981633974483»*S[WIDE]*S[WIDE])*(S[OUTER]*part(SOUND)','pi / 4','',null,maths]
])
within('days.c',[
 ['SEED,LOC,BRO','#define isKn',13,'Places of the settings, sizes of lists and the parts of packed numbers',computing],
 ['x=x<-700?-70','return k*6.9',35,'e to a power and the natural logarithm (fdlibm)',maths],
 ['enum {LIMIT,','static number c',13,'Draws at random from counters (murmur3)',maths],
 ['static void up','static int pi',7,'Places in memory and rounding',computing],
 ['static number fil','number way=0',20,'Thickness along a hair (sums of a smooth step), lengths, rounding',maths],
 ['const number o=m','static int isAfter(',2,'Rounding, names of the parts of a broken hair',computing],
 ['static int isAfter(','static word hairAt(',15,'Sorting (Shell), windings counted up to 254, "nothing" as a huge number',computing],
 ['for(int n=0;n<9&&(*x','T[j]=(tangle){(',25,'Search for a partner around an end: tries, cells, draws packed in sixteen bits',computing],
 ['void export(f','hole(RUN)[k]=hole(RUNNEXT)[k];i',18,'Tables of slipping in quarter steps, "nothing" as a huge number',computing],
 ['near+=hair[i','if(from<2){n',19,'Rounding, windings counted up to 254',computing],
 ['if(rootEnd&&','const int sh',15,'Table of crossing hairs, "unknown" and "nothing"',computing],
 ['for(int i=pieceOf(f','if(h<count)h',8,'Rounding, tries, and "nothing" as a huge number',computing],
 ['number heavy=0','static number g',2,'Rounding',computing],
 ['const number of','for(int t=0;t<6',3,'Is there hair in the piece, tries',computing],
 ['static const number n','const number ou',7,'Places in memory, rounding, "nothing" as a huge number',computing],
 ['each(k,count)if(!(hole(OUT)[k]>0))','S[TEARAT]=((',10,'Is there hair in the piece, middle of a piece',computing],
 ['static number cuffAt(','enum {SETTLED',7,'"Nothing hangs here" and "roots enough" as a huge number, rounding',computing],
 ['each(i,n){const number a','h>>=16;if(h>',19,'Strokes as whole numbers of 1/4096, neighbours weighed 1 to 4',computing],
 ['if(!hairsAre','each(g,7)for',12,'Room in lists, rounding, sorting (Shell)',computing]
])
of('grown.js',[
 ['count*section*«1.5»/laws','Hair per mm of loc where a hand has just gathered it, for the way of a hair to its loc','',[1.2,2.6],assumption],['!v.retwistEvery?«.3»:1','Share of the way to the loc that hair runs flat on the scalp where nobody ever gathers it','share',[.1,.8],assumption,'','read off photos']
])
within('grown.js',[['','',22,'Units, joints of the guide line, sizes of lists, memory for earlier days',computing]])
of('root-hairs.js',[['const together=«.5»','Share of the standing hairs that carry a loc at the least when somebody pulls at it','share',[.3,.9],assumption,'','hair that nothing holds yet is a tuft, and a hand has all of it at once'],['graspable=«10»','Shortest hair that fingers can hold','mm',[5,20],assumption],['nearest=curvature=>«1.25»/','Half of the hair that one whole turn round another hair takes','radii of curvature',[1.1,1.4],derived,'','medians of 34 to 92 turns of 4C, 4B, 4A and 3C hair in the strand study'],['max(«.45»,curvature)','Curvature below which hair counts like 3C here','1/mm',[.3,.6],assumption,'','straighter hair made no turns in the strand study']])
of('surface.js',[['const body=«.89»','Share of the half width inside which nothing of a hair can be reached','share',[.7,.97],assumption,'','as for the older locs'],['const least=«1.5»','Shortest stretch of hair that can be reached','mm',[.5,4],assumption,'','as for the older locs']])
within('surface.js',[['','',15,'Distance of the points of a hair, sizes of lists, places in an axis frame, rounding',computing]])
of('drawing.js',[
 ['return [«255», 240, 218]','Colour of a white hair: red, of 255','',[200,255],assumption],['return [255, «240», 218]','green','',[190,255],assumption],['return [255, 240, «218»]','blue','',[160,250],assumption],
 ['l = «2.8» + 5.4','Lightness of the darkest hair, of 255','',[1,8],assumption,'','shades that were matched to photos of 4C hair'],['2.8 + «5.4» * a','how much lighter single hairs are','',[0,15],assumption],['+ «4.8» * b * b','the same, for few','',[0,15],assumption],['[«1.04» * l, .84','Share of red','',[1,1.2],assumption],['l, «.84» * l','of green','',[.7,1],assumption],['«.73» * l]','of blue','',[.5,1],assumption],
 ['const open = «.85»','How much less dark a plait is inside, because every strand comes to the surface again and again','share',[.5,1],assumption],['strands > 1 ? «.35» : .5','Half width of the dark inside of a loc made of strands, against its own','share',[.2,.5],assumption],
 ['m) => «.86» + .28','Lightness of a hair changes along it: at least this share','share',[.5,1],assumption],['.86 + «.28» * draw(seed','and at most so much more','share',[0,1],assumption]
])
within('drawing.js',[['','',110,'How finely a loc is drawn from which distance, how dark the unseen inside is, sizes of lists, rounding: the picture only',computing]])
within('crew.js',[['','',4,'Room in lists',computing]])
within('crowd.js',[['','',24,'File of a solved patch: step, unit, letters at its head, distance between two hairs by which the nearest patch is chosen',computing]])
within('inside.js',[['','',25,'File of a solved block: step, unit, letters at its head, distance by which the nearest block is chosen',computing]])
within('lists.js',[['','',5,'Places in lists',computing]])
// The five words of the trade. These numbers only read a loc, nothing in the growth asks for them.
of('stages.js',[
 ['root:«25»','Stretch next to the skin that never counts as locked','mm',[10,50],professional,'05-R01','"an inch or so"'],['few:«.06»','Single ends that stand out beyond the loc are left out while they are fewer than this share of its hairs','share',[.02,.15],assumption],
 ['bud:{order:«.6»','What may be left of the starting pattern in a bud (1 = all of it)','share',[.3,.8],assumption],['skin:«12.7»','Hair next to the skin in which no bud is looked for: half an inch','mm',[5,25],assumption],['12.7,long:«5»','Least length of a bud','mm',[3,8],assumption,'05-B03','"a pea shaped knot", nobody measured one'],
 ['teen:«.9»','Share of a loc that is at least half locked from "Teen" on','share',[.7,1],assumption,'05-T17','professionals say that it does not come undone in the wash any more, nobody counts it'],['mature:«.8»','Share of a loc that is locked from "Mature" on','share',[.6,.95],assumption,'05-T19, T21'],
 ['end:{pieces:«3»','Pieces of 2 mm of hair that are looked at as the end','',[2,6],assumption],['pieces:3,order:«.4»','What may be left of the coil in a closed end','share',[.2,.6],assumption,'05-T19'],
 ['along:«8»','Stretch of a loc over which it is asked whether new growth is still loose','mm',[4,20],assumption,'','shorter than the 12.7 mm in which the trade counts new growth, longer than one piece of hair'],
 ['rooted:{free:«2»','Free hair between two holds in a firm place','mm',[1,3],assumption],['free:2,share:«.5»','Share of a loc that is firm from "Rooted" on','share',[.3,.8],assumption,'05-T16'],
])
of('frizz.js',[
 ['off=«1»','A hair stands off where it is further than this from the surface of the loc','mm',[.3,3],assumption,'','at the surface the hair of a loc thins out over about a millimetre'],['every=«.5»','Distance of the points at which a hair is looked at','mm',null,computing],
 ['bare=«1.1»','A loc stands free where hair from holes beside it makes it at most so many times as wide','',[1.02,1.5],assumption],['least=«5»','Shortest free part whose frizz is counted','mm',[2,20],assumption],['(i,f)=>«.5»','Half of a width','',null,maths],
])
of('levers.js',[['places=[[«.2»,0]','Places that stand for a whole head, in the directions of the map of the scalp','rad',null,computing]])
within('levers.js',[['','',19,'The other places that stand for a whole head, and the smallest number whose logarithm is taken',computing]])
of('stray.js',[
 ['farthest=«.3»','How far the border between two sections strays at the most, against the narrower of the two','share',[.1,.5],assumption,'','how clean parts are was never measured'],
 ['?0:«512»','First number of a column on the right','',null,computing],['toFixed(«9»)','Digits by which two columns are the same','',null,computing],
])
of('freely.js',[
 ['differ=«.45»','How much two neighbouring pieces of a head without parts differ in size','ln',[.2,.8],assumption,'05-U01, 05-U02','makers of locs only say that nobody can promise the same size or shape; nobody has measured one'],
 ['share=«.3»','Least share of its locs that a piece of scalp gets when it falls into two','share',[.1,.5],assumption],
 ['slim=«.4»','Narrowest piece, against its length','share',[.2,.7],assumption],
])
within('freely.js',[['','',10,'Outermost place, rows, columns, names and numbers of the sections as in lab/grid.js, steps on the way to a cut that leaves no strip, first number of its chances, and when two places are the same',computing]])
within('even.js',[['','',4,'Outermost place and first columns of the grid as in lab/grid.js, and a number that stands for "never"',computing]])
of('person.js',[
 ['worn=Object.freeze({locs:«110»','Locs on a middle head','locs',[70,150],assumption,'05-Z11 to 05-Z19','makers of locs count 20 to 50 thick ones on a head, 51 to 100 middle ones, 101 to 150 small ones and more thin ones; how many people wear which nobody has counted'],
 ['spread:«.45»','Spread of that number between people','ln',[.2,.8],assumption],['least:«5»','Fewest locs that a random head gets','locs',null,computing],['most:«800»','and most','locs',null,computing],
 ['freely:«.75»','Share of those who leave their hair alone that have no parts either','share',[.4,1],assumption],
])
within('person.js',[['','',4,'Heads that are kept aside (9001 to 9112), tries, largest number of a head',computing]])
within('record.js',[['','',1,'Rounding',computing]])
within('root-hairs.js',[['','',7,'Points of a guide line, rounding, the two shares of the root hairs whose heights every guide keeps (0.6 and 0.95, asked for by the scalp)',computing]])
within('settings.js',[['','',1,'Rounding',computing]])
within('square.js',[['','',17,'Number of a head, points of a hair, smooth curve through points, rounding',computing]])
within('summary.js',[['','',1,'Rounding',computing]])
within('vectors.js',[['','',1,'Rounding',computing]])
within('way.js',[['','',17,'Axes along a smooth curve',maths]])
within('random.js',[['','',118,'Draws at random from counters (murmur3), what each draw is for, polynomials of the normal distribution',maths]])
within('mathx.js',[['','',62,'e to a power, logarithm, sine, cosine, angle (fdlibm)',maths]])
within('checksum.js',[['','',19,'Checksum of a head (murmur3)',maths]])
/** @type {readonly {file:string,text:string,at:number,value:number,what:string,unit:string,low:?number,high:?number,evidence:string,ids:string,note:string}[]} `at` = where the number begins in the text */
export const numbers=Object.freeze(rows)
/** @type {readonly {file:string,from:string,to:string,count:number,what:string,evidence:string}[]} */
export const stretches=Object.freeze(parts)
/** Kinds of evidence that say something about hair, and not only how the program counts. */
export const physical=[measured,derived,professional,hypothesis,assumption]
/** A program without its comments and its texts in quotation marks, but of the same length, so that a place in one is the same place in the other. */
export function bare(source){
 let out='',i=0;const blank=s=>s.replace(/[^\n]/g,' ')
 while(i<source.length){
  const c=source[i],d=source[i+1]
  if(c==='/'&&d==='/'){const e=source.indexOf('\n',i),j=e<0?source.length:e;out+=blank(source.slice(i,j));i=j}
  else if(c==='/'&&d==='*'){const j=source.indexOf('*/',i+2)+2;out+=blank(source.slice(i,j));i=j}
  else if(c==="'"||c==='"'||c==='`'){let j=i+1;while(j<source.length&&source[j]!==c){if(source[j]==='\\')j++;j++}out+=c+blank(source.slice(i+1,j))+c;i=j+1}
  else{out+=c;i++}
 }
 return out
}
/** Numbers that need no row of their own: counting, halves of a turn, hundreds. */
const plain=/^(0|1|2|3|4|10|100|1000)$/
/** Every other number of a program with its place. @returns {{value:number,at:number,line:number}[]} */
export function numbersOf(source){
 const text=bare(source);return [...text.matchAll(/(?<![\w$.])(0x[0-9a-f]+|\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?)(?![\w$])/gi)].filter(m=>!plain.test(m[1])).map(m=>({value:Number(m[1]),at:m.index,line:text.slice(0,m.index).split('\n').length}))
}
