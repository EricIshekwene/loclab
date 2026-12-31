// Where the numbers of a grown head come from, in words: on whom it was measured, who measured it, and a page that a reader can open.
// variables.js names one of these in every row, so the card of the interface can show it. The row ids of the research files (01-J01 and so on)
// stay in `ids` for whoever checks the numbers. `who` starts with the people or the material, never with a judgement.
const from=(who,source,url)=>Object.freeze({who,source,url})
/** @type {Record<string,{who:string,source:string,url?:string}>} */
export const sources=Object.freeze({
 choice:from('','free choice'),
 loussouarn:from('427 people of African descent, 18 to 35 years old','Loussouarn et al. 2016','https://doi.org/10.1684/ejd.2015.2726'),
 loussouarnPhase:from('427 people of African descent: 12 % of their hairs rest, the rest is calculated','Loussouarn et al. 2016, own calculation','https://doi.org/10.1684/ejd.2015.2726'),
 loussouarnAge:from('2,249 people of 24 groups, 18 to 35 years old; only the direction comes from them','Loussouarn et al. 2016','https://doi.org/10.1684/ejd.2015.2726'),
 gaines:from('one sample of 4C hair, 12 to 15 hairs','Gaines et al. 2025, patent application','https://patents.google.com/patent/US20250085269A1/en'),
 photos:from('10 heads of mixed African and European descent, measured by us on published photos','photos of Lasisi et al. 2021','https://doi.org/10.5281/zenodo.4289252'),
 lasisi:from('36 people of African descent, and 10 heads measured by us on published photos','Lasisi et al. 2016 and 2021','https://doi.org/10.1002/ajpa.22971'),
 kamath:from('31 twists in hair of Black people in the USA: 55 % turned one way. How often one hair changes over was not measured','Kamath et al. 1984','https://library.scconline.org/v035n01/26'),
 hutchinson:from('women with long hair, none of African descent; only the summary could be read','Hutchinson and Thompson 1997','https://doi.org/10.1111/j.1365-2133.1997.tb14888.x'),
 maymone:from('a review: hair of people of African descent turns gray from the mid-forties on average. How long it takes is assumed','Maymone et al. 2021','https://pmc.ncbi.nlm.nih.gov/articles/PMC7869811/'),
 halloy:from('three men, two of them balding, followed for up to 12 years; descent not stated','Halloy et al. 2000','https://pmc.ncbi.nlm.nih.gov/articles/PMC26947'),
 halloyOne:from('one man without balding, about 100 hair holes over 12 years','Halloy et al. 2000','https://pmc.ncbi.nlm.nih.gov/articles/PMC26947'),
 bernard:from('ten men, some of them balding; descent not stated','Bernard 2012','https://doi.org/10.1111/j.1600-0625.2012.01457.x'),
 waiting:from('young people of 15 to 20 years: hairs that were ready to fall, divided by hairs that fall in a day','Van Neste 2021, own calculation','https://www.oaepublish.com/articles/2347-9264.2020.220'),
 thickness:from('healthy people of 15 to 20 years','Van Neste 2021, own calculation','https://www.oaepublish.com/articles/2347-9264.2020.220'),
 miyazawa:from('7 people, 3 to 4 hairs each; descent not stated','Miyazawa and Uematsu 1992, own calculation','https://doi.org/10.1097/00007691-199212000-00015'),
 season:from('41 Chinese and 14 British adults','Liu et al. 2014, read in a dermatologist\'s summary','https://donovanmedical.com/hair-blog/seasonal-shedding-2'),
 sinclair:from('928 women with thinning hair','Sinclair et al. 2005','https://doi.org/10.1111/j.1365-2133.2005.06310.x'),
 khumalo:from('12 people of African descent with uncut hair: its ends are broken ends. How the lengths spread was never measured','Khumalo et al. 2000','https://doi.org/10.1067/mjd.2000.107958'),
 washing:from('ten advice pages for locs, and 85 women with type 4 hair for the long end','own count; Gourion-Arsiquaud et al. 2026','https://pmc.ncbi.nlm.nih.gov/articles/PMC13727697/'),
 firstWash:from('four advice pages for new locs, 10 to 35 days','Loc Sanity, Hair.com, Blavity, Curl Centric','https://locsanity.com/blogs/news/how-often-should-you-wash-your-locs'),
 washRubs:from('nobody counted it: calculated for ten fingers that move 30 mm','own calculation'),
 washHand:from('nobody measured a hand: a robot that washes hair is told to press with 5 N','US patent 9089195','https://patents.google.com/patent/US9089195B2/en'),
 nightMoves:from('nine young adults: small turns of the neck in bed','study of neck motion in daily life, Spine 2009','https://pmc.ncbi.nlm.nih.gov/articles/PMC2867363/'),
 nobody:from('nobody measured it','own assumption'),
 sleep:from('664 Danish workers, several nights at home','Skarpsno et al. 2017','https://pmc.ncbi.nlm.nih.gov/articles/PMC5677378/'),
 touch:from('39 students in an office in China, straight hair','Zhang et al. 2020','https://pmc.ncbi.nlm.nih.gov/articles/PMC7320184/'),
 retwist:from('two salons, and 14 readers who wrote how long theirs stayed neat','The Digital Loctician 2021 and salon pages','https://digitalloctician.com/how-long-should-a-retwist-last/'),
})
