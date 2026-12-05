/**
 * Hand-written field marks for common North American birds, written for
 * beginners: what to look for, and how to tell a species from its look-alikes.
 * These are the "clues" the app teaches. They come from the team, not the
 * model, and they are labelled that way in the UI.
 *
 * Lookup is by scientific name first, then common name, because taxonomies
 * differ slightly between BioCLIP's TreeOfLife labels and other sources.
 */
export interface LookAlike {
  name: string;
  tip: string;
}

export interface FieldGuide {
  common: string;
  scientific: string;
  marks: string[];
  lookAlikes?: LookAlike[];
}

const GUIDES: FieldGuide[] = [
  { common: "American Robin", scientific: "Turdus migratorius",
    marks: ["Orange-red breast", "Dark gray to blackish head with broken white eye-ring", "Yellow bill"],
    lookAlikes: [{ name: "Eastern Towhee", tip: "Towhee has a black hood and only rusty sides, with a white belly." }] },
  { common: "House Finch", scientific: "Haemorhous mexicanus",
    marks: ["Male: red on head and breast, fading into brown", "Blurry brown streaks on the belly and sides", "Plain brown cheeks; females have a plain face"],
    lookAlikes: [{ name: "Purple Finch", tip: "Purple Finch males are raspberry-washed over the back too, with clean, unstreaked sides. Females have a bold white eyebrow." }] },
  { common: "Purple Finch", scientific: "Haemorhous purpureus",
    marks: ["Male: raspberry wash over head, breast, and back", "Sides mostly unstreaked", "Female: bold white eyebrow and dark cheek patch"],
    lookAlikes: [{ name: "House Finch", tip: "House Finch has a plainer face, brown streaky sides, and red mostly on the head and breast." }] },
  { common: "Northern Cardinal", scientific: "Cardinalis cardinalis",
    marks: ["Pointed crest", "Thick red-orange cone-shaped bill", "Male all red with a black face; female warm tan with red tinges"] },
  { common: "Blue Jay", scientific: "Cyanocitta cristata",
    marks: ["Blue crest", "Black necklace across a pale chest", "White wing bars and white tail corners"],
    lookAlikes: [{ name: "Steller's Jay", tip: "Steller's Jay has a sooty black head and crest and no white in the wings." }] },
  { common: "Steller's Jay", scientific: "Cyanocitta stelleri",
    marks: ["Charcoal-black head and tall crest", "Deep blue body and wings", "Faint pale streaks on the forehead"] },
  { common: "California Scrub-Jay", scientific: "Aphelocoma californica",
    marks: ["No crest", "Blue head, wings, and tail with a gray-brown back", "Pale throat edged by a blue necklace"] },
  { common: "American Goldfinch", scientific: "Spinus tristis",
    marks: ["Summer male bright yellow with a black cap", "Black wings with white wing bars", "Small pink cone-shaped bill; winter birds are dull olive"] },
  { common: "Black-capped Chickadee", scientific: "Poecile atricapillus",
    marks: ["Black cap and black bib", "Bright white cheeks", "Buffy sides and white edges on wing feathers"],
    lookAlikes: [{ name: "Carolina Chickadee", tip: "Carolina has less white in the wing and a neater lower edge to the bib. Range is the best clue." }] },
  { common: "Carolina Chickadee", scientific: "Poecile carolinensis",
    marks: ["Black cap and bib with white cheeks", "Grayer sides than Black-capped", "Little white edging on the wing"] },
  { common: "Tufted Titmouse", scientific: "Baeolophus bicolor",
    marks: ["Gray crest", "Black patch just above the bill", "Rusty wash on the sides; large dark eye"] },
  { common: "White-breasted Nuthatch", scientific: "Sitta carolinensis",
    marks: ["Black or gray cap on a white face", "Blue-gray back", "Often climbs headfirst down trunks; rusty under the tail"],
    lookAlikes: [{ name: "Red-breasted Nuthatch", tip: "Red-breasted has a black stripe through the eye, a white eyebrow, and rusty underparts." }] },
  { common: "Red-breasted Nuthatch", scientific: "Sitta canadensis",
    marks: ["Black stripe through the eye with a white eyebrow above", "Rusty-orange underparts", "Short tail, climbs headfirst"] },
  { common: "Downy Woodpecker", scientific: "Dryobates pubescens",
    marks: ["Small woodpecker with a short bill (much shorter than the head)", "White stripe down the back", "Black spots on the white outer tail feathers"],
    lookAlikes: [{ name: "Hairy Woodpecker", tip: "Hairy is larger with a bill nearly as long as its head, and clean white outer tail feathers." }] },
  { common: "Hairy Woodpecker", scientific: "Dryobates villosus",
    marks: ["Bill nearly as long as the head", "White stripe down the back", "Unmarked white outer tail feathers"],
    lookAlikes: [{ name: "Downy Woodpecker", tip: "Downy is smaller with a stubby bill and black spots on its outer tail." }] },
  { common: "Red-bellied Woodpecker", scientific: "Melanerpes carolinus",
    marks: ["Black-and-white zebra-barred back", "Red on the back of the head (and crown on males)", "Pale face and underparts; the red belly is hard to see"] },
  { common: "Northern Flicker", scientific: "Colaptes auratus",
    marks: ["Brown back with black bars", "Black crescent bib and spotted belly", "White rump flashes in flight"] },
  { common: "Mourning Dove", scientific: "Zenaida macroura",
    marks: ["Slim body, small head, long pointed tail", "Soft tan-gray overall", "Black spots on the wings"],
    lookAlikes: [{ name: "Rock Pigeon", tip: "Rock Pigeon is chunkier with a short square tail and two black wing bars." }] },
  { common: "Rock Pigeon", scientific: "Columba livia",
    marks: ["Chunky with a short, square tail", "Usually gray with two black wing bars", "Iridescent green-purple neck"] },
  { common: "House Sparrow", scientific: "Passer domesticus",
    marks: ["Male: gray crown, black bib, chestnut nape", "Female: plain buffy-brown with a pale line behind the eye", "Stocky with a thick bill"],
    lookAlikes: [{ name: "Song Sparrow", tip: "Song Sparrow has a heavily streaked breast with a central spot." }] },
  { common: "Song Sparrow", scientific: "Melospiza melodia",
    marks: ["Thick brown streaks on the breast that merge into a central spot", "Long, rounded tail", "Gray eyebrow and brown stripe behind the eye"] },
  { common: "White-throated Sparrow", scientific: "Zonotrichia albicollis",
    marks: ["Crisp white throat patch", "Yellow spot between the eye and bill", "Black-and-white or tan-striped head"],
    lookAlikes: [{ name: "White-crowned Sparrow", tip: "White-crowned has no white throat or yellow spot, and has a pinkish or orange bill." }] },
  { common: "White-crowned Sparrow", scientific: "Zonotrichia leucophrys",
    marks: ["Bold black-and-white crown stripes", "Pink to orange bill", "Plain gray breast"] },
  { common: "Dark-eyed Junco", scientific: "Junco hyemalis",
    marks: ["Slate-gray hood (brown in some forms)", "Clean white belly", "Pale pink bill; white outer tail feathers flash in flight"] },
  { common: "Chipping Sparrow", scientific: "Spizella passerina",
    marks: ["Rusty cap", "Black line through the eye under a white eyebrow", "Plain gray breast"] },
  { common: "European Starling", scientific: "Sturnus vulgaris",
    marks: ["Glossy black with purple-green sheen", "Short tail and pointed bill (yellow in spring)", "White speckles in fall and winter"],
    lookAlikes: [{ name: "Common Grackle", tip: "Grackle is longer with a long keel-shaped tail and a pale yellow eye." }] },
  { common: "Common Grackle", scientific: "Quiscalus quiscula",
    marks: ["Long, keel-shaped tail", "Pale yellow eye", "Iridescent purple or bronze head"] },
  { common: "Red-winged Blackbird", scientific: "Agelaius phoeniceus",
    marks: ["Male black with red-and-yellow shoulder patches", "Female heavily streaked brown, like a big sparrow", "Sharp, pointed bill"] },
  { common: "Brown-headed Cowbird", scientific: "Molothrus ater",
    marks: ["Male glossy black with a brown head", "Short, thick cone-shaped bill", "Female plain gray-brown"] },
  { common: "American Crow", scientific: "Corvus brachyrhynchos",
    marks: ["All black, including bill and legs", "Fan-shaped tail in flight", "Familiar 'caw' call"],
    lookAlikes: [{ name: "Common Raven", tip: "Raven is bigger with a heavier bill, shaggy throat, and wedge-shaped tail." }] },
  { common: "Common Raven", scientific: "Corvus corax",
    marks: ["Very large and all black", "Heavy bill and shaggy throat feathers", "Wedge-shaped tail in flight; deep croak"] },
  { common: "Cedar Waxwing", scientific: "Bombycilla cedrorum",
    marks: ["Sleek crest", "Black mask edged in white", "Yellow tail tip and red waxy wingtips"] },
  { common: "Gray Catbird", scientific: "Dumetella carolinensis",
    marks: ["Slate-gray all over", "Small black cap", "Rusty patch under the tail"] },
  { common: "Northern Mockingbird", scientific: "Mimus polyglottos",
    marks: ["Gray above, paler below", "White wing patches flash in flight", "Long tail with white outer feathers"] },
  { common: "Eastern Bluebird", scientific: "Sialia sialis",
    marks: ["Bright blue back and wings", "Rusty-orange throat and breast", "White belly"] },
  { common: "Barn Swallow", scientific: "Hirundo rustica",
    marks: ["Deeply forked tail", "Glossy blue back", "Rusty throat and orange-buff underparts"],
    lookAlikes: [{ name: "Tree Swallow", tip: "Tree Swallow has clean white underparts and only a slight notch in the tail." }] },
  { common: "Tree Swallow", scientific: "Tachycineta bicolor",
    marks: ["Iridescent blue-green above", "Clean white below", "Slightly notched tail"] },
  { common: "Ruby-throated Hummingbird", scientific: "Archilochus colubris",
    marks: ["Tiny with a long, needle-like bill", "Green back", "Male has a ruby-red throat that can look black"] },
  { common: "Anna's Hummingbird", scientific: "Calypte anna",
    marks: ["Male has a rose-pink crown and throat", "Green back, grayish underparts", "Stockier than most hummingbirds"] },
  { common: "Mallard", scientific: "Anas platyrhynchos",
    marks: ["Male: green head, white neck ring, yellow bill", "Female: mottled brown with an orange-and-black bill", "Blue wing patch bordered in white"] },
  { common: "Canada Goose", scientific: "Branta canadensis",
    marks: ["Black head and long black neck", "White chinstrap", "Brown body with a pale chest"] },
  { common: "Great Blue Heron", scientific: "Ardea herodias",
    marks: ["Very tall, gray-blue wader", "Dagger-like yellowish bill", "Black stripe above the eye"] },
  { common: "Great Egret", scientific: "Ardea alba",
    marks: ["Tall and all white", "Yellow bill", "Black legs and feet"],
    lookAlikes: [{ name: "Snowy Egret", tip: "Snowy Egret is smaller with a black bill and bright yellow feet." }] },
  { common: "Red-tailed Hawk", scientific: "Buteo jamaicensis",
    marks: ["Brick-red tail on adults", "Dark band of streaks across the belly", "Dark bar on the leading edge of the underwing"] },
  { common: "Cooper's Hawk", scientific: "Astur cooperii",
    marks: ["Long, rounded tail with dark bands", "Dark cap contrasting with a paler nape", "Rusty barring on the chest (adults)"],
    lookAlikes: [{ name: "Sharp-shinned Hawk", tip: "Sharp-shinned is smaller with a smaller head and a square-tipped tail." }] },
  { common: "Bald Eagle", scientific: "Haliaeetus leucocephalus",
    marks: ["White head and tail (adults)", "Massive yellow bill", "Dark brown body; young birds are mottled brown"] },
  { common: "Turkey Vulture", scientific: "Cathartes aura",
    marks: ["Small, bare red head", "Two-toned underwings: dark front, silvery flight feathers", "Wobbly glide with wings in a shallow V"] },
  { common: "Osprey", scientific: "Pandion haliaetus",
    marks: ["White underparts", "Dark stripe through the eye", "Long wings with a crooked 'M' shape in flight"] },
  { common: "Killdeer", scientific: "Charadrius vociferus",
    marks: ["Two black bands across a white breast", "Brown back", "Orange rump visible in flight"] },
  { common: "Yellow-rumped Warbler", scientific: "Setophaga coronata",
    marks: ["Yellow patch on the rump", "Yellow patches on the sides", "Gray or brown with streaks; white or yellow throat"] },
  { common: "Spotted Towhee", scientific: "Pipilo maculatus",
    marks: ["Black hood and red eye", "White spots on the back and wings", "Rufous sides and white belly"],
    lookAlikes: [{ name: "Eastern Towhee", tip: "Eastern Towhee has no white spotting on the back." }] },
  { common: "Eastern Towhee", scientific: "Pipilo erythrophthalmus",
    marks: ["Black (male) or brown (female) hood", "Rufous sides with a white belly", "Unspotted back"] },
  { common: "Belted Kingfisher", scientific: "Megaceryle alcyon",
    marks: ["Shaggy crest and big head", "Blue-gray band across the white chest", "Females also have a rusty belly band"] },
];

const bySci = new Map(GUIDES.map((g) => [g.scientific.toLowerCase(), g]));
const byCommon = new Map(GUIDES.map((g) => [g.common.toLowerCase(), g]));

export function fieldGuide(scientific?: string, common?: string): FieldGuide | null {
  return (
    (scientific && bySci.get(scientific.toLowerCase())) ||
    (common && byCommon.get(common.toLowerCase())) ||
    null
  );
}

/** Every species with hand-written field marks (used as fallback quiz options). */
export const guidedSpecies = (): { scientific_name: string; common_name: string }[] =>
  GUIDES.map((g) => ({ scientific_name: g.scientific, common_name: g.common }));
