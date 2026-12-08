# 3D craft: what a finished 3D view can do

A menu in plain words, for deciding what to build. "Today" says what the library does now; check it against the code before relying on it. Cost: S (a day or less), M (a few days), L (a rebuild). The engine is three.js (`src/stage.js`).

## Light and surface
| Technique | In plain words | Today | Cost |
|---|---|---|---|
| Cast shadows, soft | Things throw shadows on what is under them, so height reads at once | none | M |
| Contact shading (ambient occlusion) | Corners and the foot of a building darken, so objects sit on the ground | none | M |
| Surroundings to reflect (image-based light) | Metal and glass pick up a sky or studio around them; the cure for the plastic look | none | S |
| Physical materials | Matte, metal, glass and glowing light behave differently | basic and standard | M |
| Selective glow | Only lamps and picked things glow, not every pale surface | whole picture | M |
| Smooth edges with glow on | The glow passes can drop edge smoothing, leaving jagged lines (verify) | unverified | S |
| Colour and exposure | One film curve and brightness setting shared by all views | glow views only | S |

## Depth you can feel
| Technique | In plain words | Today | Cost |
|---|---|---|---|
| Fog and haze tuned per view | The far side fades, near stays crisp | on/off distances | S |
| Depth of field | What you look at is sharp, the rest soft, like a photograph | none | M |
| Ground, grid or reflective floor | A surface to judge distance and height against | some views | S |
| Drop lines and ground footprints | A thin stem from a floating point to the floor shows where it is | none | S |
| Slow idle drift | A little movement shows depth without touching anything (off for reduced motion) | some views | S |
| Flat-ish lens choice | A narrow lens for reading, a wide one for drama | two settings | S |

## Names and marks
| Technique | In plain words | Today | Cost |
|---|---|---|---|
| Names that know depth | A name behind a building hides or fades | always on top | M |
| Names drawn in the 3D scene (SDF text) | Crisp at any zoom, can lie on a floor or wrap a ring | page elements | L |
| Level of detail | Far: topic names. Near: note names. Nearer: facts | fixed set | M |
| Leader lines | A name set aside with a line to its thing, so nothing is covered | none | M |
| Marks as objects | A flag, halo on the ground or coloured rim instead of a circle on the glass | flat rings | M |

## Links
| Technique | In plain words | Today | Cost |
|---|---|---|---|
| Thick lines and tubes | Lines with real width that taper | mostly 1 px or tubes | S |
| Bundling | Links going the same way run together like cables | none | M |
| Arcs with height | Links rise over the model, longer ones higher | some views | S |
| Flowing dots | Direction and traffic seen as movement | some views | S |
| Focus and dim | Pick a thing: its links light, everything else steps back | partial | S |

## Moving through it
| Technique | In plain words | Today | Cost |
|---|---|---|---|
| Glide (damping) | The model keeps turning briefly and settles | none | S |
| Zoom to the pointer | Zoom goes where you point, not to the middle | none | S |
| Move in 3D, top and side views, reset | Shift-drag to slide; one press back to a known angle | none | S |
| Fly to a note, and Back | The camera travels there and can return | none | M |
| Morph between 2D and 3D, and between views | Notes travel to their new places, so you keep track | jump | M |
| Guided tour | The camera shows the three things worth looking at | none | M |
| Walk-through | Stand in the city and look around | none | L |
| Mini map | A small overview showing where you are looking | none | M |

## Meaning
| Technique | In plain words | Today | Cost |
|---|---|---|---|
| A choosable height | Height = age, upkeep, links or tasks, with a scale | fixed per view | M |
| Axis and scale in the scene | Rulers and floor labels so height is a number | none | S |
| Time slider | Watch the view grow month by month | one view | M |
| Cut-away / slice | Hide everything above a level to look inside | none | M |
| Compare two moments | Ghost of last month behind today | none | M |
| Path between two notes | The route lifts and lights | some views | M |

## Speed and reach
| Technique | In plain words | Today | Cost |
|---|---|---|---|
| Instancing | Thousands of repeats drawn at once | many views | S |
| Quality levels | Full effects on a PC, lighter when frames are slow | none | M |
| Draw only on change | Saves battery | done | - |
| Picture export | A high-resolution still or short turning clip | still only | S |
| Headset viewing (WebXR) | Stand inside the graph | none | L |
