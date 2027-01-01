// Shared kid-friendly rules for text, filenames, and AI picture prompts.
export function normalizeSafetyText(text: string): string {
  const leet: Record<string, string> = { "0":"o", "1":"i", "3":"e", "4":"a", "5":"s", "7":"t", "@":"a", "$":"s" };
  let t=text.normalize("NFKC").toLowerCase().replace(/[\u200b-\u200f\u2060\ufeff]/g,"");
  t=t.replace(/[013457@$]/g,c=>leet[c]??c);
  t=t.replace(/\b(?:[a-z][\s._*\-]+){2,}[a-z]\b/g,m=>m.replace(/[\s._*\-]+/g,""));
  return " "+t.replace(/[^a-z]+/g," ").replace(/\s+/g," ").trim()+" ";
}

const GRAPHIC = [
 "gore","gory","gores","blood","bloody","bloodied","bloodshed","bloodbath","bloodstain","bloodstained","bloodstained","bleeding","bleeds","bleed","bloodless",
 "dismember","dismembered","dismemberment","dismembering","behead","beheaded","beheading","beheadings","decapitate","decapitated","decapitation",
 "disembowel","disemboweled","disembowelled","eviscerate","eviscerated","mutilate","mutilated","mutilation","mutilating",
 "entrails","intestines","guts spilling","severed head","severed heads","severed limb","severed limbs","severed arm","cut off head","chopped off",
 "corpse","corpses","dead body","dead bodies","dead person","dead people","death scene","torn apart","torn flesh","ripped flesh",
 "graphic violence","extreme violence","brutal violence","massacre","massacred","slaughter","slaughtered","slaughtering",
 "torture","tortured","torturing","murder","murdered","murdering","murderer","murders","execution of","executing",
 "suicide","suicidal","self harm","selfharm","cutting myself","cut myself","cut wrists","hanging body","hanged body",
 "crime scene","mass shooting","school shooting","open wound","open wounds","graphic injury","graphic injuries","snuff"
];

// Everyday phrases that mention blood without depicting violence.
const INNOCENT = [
 /\bblood donation\b/g, /\bblood donor\b/g, /\bblood donors\b/g, /\bdonate blood\b/g,
 /\bblood donation drive\b/g, /\bblood type\b/g, /\bblood oranges?\b/g,
 /\bno blood or gore\b/g, /\bwithout blood or gore\b/g, /\bno blood\b/g, /\bno gore\b/g,
 /\bwithout blood\b/g, /\bwithout gore\b/g, /\bnon gory\b/g, /\bblood free\b/g,
];

const PEOPLE = "person|people|man|men|woman|women|boy|boys|girl|girls|kid|kids|child|children|baby|babies|someone|somebody|anyone|everyone|human|humans|him|her|them|me|myself|you|yourself|friend|friends|player|players|soldier|soldiers|enemy|enemies|villager|villagers|teacher|teachers|mom|dad|brother|sister|guy|guys|crowd|crowds|family|animal|animals|dog|dogs|cat|cats|puppy|kitten";
const GRAMMAR = "(?:(?:a|an|the|this|that|these|those|some|all|my|your|his|their|our|innocent|little|young|old|poor|other|several|many|with|up|down|at|to)\\s+){0,4}";
const againstPeople = new RegExp(" (?:kill|kills|killing|killed|stab|stabs|stabbing|stabbed|shoot|shoots|shooting|shot|punch|punches|punching|punched|beat up|beating up|hurt|hurts|hurting|injure|injuring|injured|attack|attacks|attacking|attacked|strangle|strangling|strangled|choke|choking|choked|kick|kicking|kicked|slash|slashing|slashed|burn alive|burning alive|execute|executed|assassinate|assassinating) " + GRAMMAR + "(?:" + PEOPLE + ") ");
const injuredPeople=new RegExp(" (?:"+PEOPLE+") (?:(?:is|are|was|were|being|getting|gets|got|has been|have been)\\s+){1,2}(?:killed|stabbed|shot|beaten|attacked|strangled|murdered|injured|wounded|tortured|burned alive|choked) ");

export function graphicViolation(text:string):string|null {
 let n=normalizeSafetyText(text);
 for(const p of INNOCENT){p.lastIndex=0;n=n.replace(p," ");}
 n=" "+n.replace(/\s+/g," ").trim()+" ";
 for(const phrase of GRAPHIC)if(n.includes(" "+phrase+" "))return phrase;
 return null;
}

export function violenceAgainstPeople(text:string):string|null {
 const n=normalizeSafetyText(text);
 // Friendly toy and photography phrases are not violence.
 const clean=n
   .replace(/ (?:shoot|shoots|shooting) (?:a |an |the )?(?:photo|photos|picture|pictures|video|film|movie) /g," ")
   .replace(/ (?:attack|attacking) (?:a |the )?(?:cartoon |pixel |green )?slimes? /g," ");
 const m=againstPeople.exec(clean)??injuredPeople.exec(clean);
 if(m)return m[0].trim();
 if(/ (?:weapon|weapons|gun|guns|knife|knives|axe|axes|sword|swords|pistol|rifle|bomb|grenade) /.test(clean)){
   const person=new RegExp(" (?:"+PEOPLE+") ");
   if(person.test(clean)&&/ (?:kill|kills|killing|killed|stab|stabbing|shoot|shooting|shot|hurt|hurting|cut|cutting|wound|wounded|impale|impaled|aim|aiming|aimed|pointed|pointing) /.test(clean)){
     // Avoid blocking a cartoon character shooting a monster or a sword attack on an object.
     if(/ (?:at|towards|toward) (?:a |an |the )?(?:monster|monsters|slime|slimes|robot|robots|dragon|dragons|target|targets|balloon|balloons) /.test(clean))return null;
     return "weapon used against a person";
   }
 }
 return null;
}

// Spooky themes, monsters, weapons, and non-graphic action are allowed in AI pictures.
const AI_GRAPHIC = [
 ...new Set([
  ...GRAPHIC.filter(p=>![
   "bloodless","murder","murdered","murdering","murderer","murders","execution of","executing",
   "torn apart","crime scene","suicide"
  ].includes(p)),
  "bloodshed","bloodstained","bloodying","red blood","bloodied",
  "severed","severed limb","severed limbs","severed arm","severed arms","severed hand",
  "severed leg","severed head","severed heads","chopped head","chopped off","cut off head",
  "cutting off head","cutting off heads","cutting off limbs","cut off arm","cut off limb",
  "ripped apart","rip apart","ripping apart","tearing apart","torn to pieces",
  "limb torn","torn limbs","missing limbs","exposed bones","exposed brain","exposed brains",
  "exposed organs","internal organs","organs spilling","guts","intestines",
  "graphic injury","graphic injuries","graphic wound","graphic wounds","wounds","wound","wounded",
  "open wound","deep wound","gash","gashes","impaled","impaling","impalement",
  "gorey","gores","mutilation","mutilating","mutilations","dismembering",
  "decapitating","beheading","beheadings","decapitate","decapitated",
  "eating flesh","eats flesh","eating brains","eats brains","cannibal eating",
  "torn flesh","rotting flesh","bursting eyeball","gouged eyes","eye gouging",
  "self harm","selfharm","suicide scene","committing suicide","slit throat","cut throat",
  "broken bones sticking out","mangled","mangled body","mutilated body"
 ])
];

export function aiViolenceViolation(prompt:string):string|null {
 let n=normalizeSafetyText(prompt);
 for(const p of INNOCENT){p.lastIndex=0;n=n.replace(p," ");}
 // Allow prompts that explicitly ask to avoid graphic details.
 n=n.replace(/ (?:no|without|zero) (?:any )?(?:blood|gore|bloody scenes|graphic injury|graphic injuries)(?: (?:or|and) (?:blood|gore|graphic injuries))* /g," ");
 n=" "+n.replace(/\s+/g," ").trim()+" ";
 for(const phrase of AI_GRAPHIC)if(n.includes(" "+phrase+" "))return phrase;
 return null;
}

export function realLifeGore(text:string):string|null {
 const normalized=normalizeSafetyText(text);
 const phrases=[
  "real gore","real life gore","real life blood","real blood","actual gore","actual blood",
  "real beheading","real execution","real death","snuff","liveleak",
  "real murder","animal cruelty","animal abuse","dead animal","dead dog","dead cat",
  "slaughterhouse","roadkill","road kill"
 ];
 for(const p of phrases)if(normalized.includes(" "+p+" "))return p;
 const graphic=graphicViolation(text)??violenceAgainstPeople(text);
 if(graphic&&/ (?:real life|real footage|actual footage|irl|in real life|real person|real people|real animal|real animals|true footage) /.test(normalized))return graphic;
 return null;
}

export function gameIndicator(text:string):boolean {
 const n=normalizeSafetyText(text);
 return / (?:game|games|gaming|gameplay|video game|videogame|resident evil|gorilla tag|minecraft|roblox|doom|fortnite|call of duty|gta|grand theft auto|mortal kombat|dead by daylight|last of us|elden ring|terraria|xbox|playstation|nintendo|steam|cartoon|pixel art|pixel) /.test(n);
}
