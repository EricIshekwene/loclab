# Where every function of the old interface is now

The interface before the redesign (commit 596a5b4) had 187 controls in five
places: the page itself, its cards made with React, the tray for root contact,
the test with a parting, and the bundle test inside it. This table lists every
one of them, where its function is now, and which browser test drives it. The
tests are in this folder, `npm run e2e` runs them on a desktop and a phone size.

A function that is now automatic, or that a rule of the project moved to
another view, says so.

## The page

| Old control | Now | Test |
| --- | --- | --- |
| Open workspaces (Studio, Trials) | Card "Tests", page "Try many heads" | tests: many heads |
| Full head, Two locs | Tabs at the top. Both show the same head | full: one head in every view |
| Undo last edit | Button beside Randomize, menu, Ctrl or ⌘ Z. Redo is new | hair: undo and redo |
| Save view as PNG | Menu "Save a picture", always in full detail | files: picture |
| Instructions | Menu "How LocLab works" | start: help |
| Load, file field | Menu "Open a file…", or drop a file on the page | files: open |
| Save case | Menu "Save this case" | files: save |
| Hide settings, settings sheet | Close the card, or Esc | start: cards |
| 3/4, Front, Crown, Back | Balls of the small axis figure, keys 0 to 5, menu. Both sides are new | view: directions |
| Hair, Roots, Guides | Card "What to show" (V), menu | view: layers |
| Root contact badge | Page "Press two roots together" says what ran for which day | tests: root contact |
| Retry, Open Two locs instead | A failure says what happened. Detail is chosen to fit the memory, so a head that is too large no longer happens | start: failure |
| Fit this view | "Fit" (F), menu | view: fit |
| Zoom in, zoom out | Wheel, pinch, + and −, menu | view: zoom |
| Ground grid | Card "What to show": scale and floor grid | view: switches |
| Orbit | Drag anywhere. With a tool in the hand: beside the hair, or drag the small axis figure | view: turning |
| Pan | Right button, Shift, or two fingers | view: turning |
| Pull loc | Real physics on, then drag a loc. P, the card "Tools" and "Pull this loc" on the label of a loc switch it on as well | tools: pull a loc |
| Pull hair | "Pull a hair" in the bar of real physics or the card "Tools" (H), in Two locs and Scalp. On the full head only locs are pulled | tools: pull a hair |
| Upright | R, card "Tools", menu | tools: the head |
| Inspect this loc | Click a loc: its label, then "Details" | loc: details |
| Root | Label or card of the loc: "Zoom to its root" | loc: closer |
| Fit loc | Card of the loc: "Show the whole loc" | loc: closer |
| Dismiss selection | X on the label ("Let go of this loc"), or Esc | loc: details |
| Play | Play button beside the time track, Space, or the switch "Real physics" in the card "Tools" | tools: real physics |
| Static | The same button or switch. "Back to rest" in the card "Tools", under "Other ways back", brings everything home | tools: real physics |
| Earth | Card "Tools", under "Other ways back": "Let the hair hang" | tools: real physics |
| Tabs Hair, Growth, Vary, Inspect, Trials | Cards Hair, Head, Growth, Tools, Tests, and the card of a loc | start: cards |
| Reset all | Card "Hair": "Reset everything" | hair: start again |
| Presets, Apply | Menu "New head…" | hair: new head |
| Loose hairs gather in groups | Card "Hair", "Roots and surface" | hair: surface |
| Irregular winding | Card "Hair", "Roots and surface" | hair: surface |
| Redraw starting lengths | Card "Hair", "How the locs differ": "Draw new lengths" | hair: lengths |
| Measure root contact | Card "Tests", page "Press two roots together" | tests: root contact |
| Choose on head | "Open L01.06 and R01.06 in Two locs" on the card of a loc. In Two locs the menu opens any loc by its name | full: neighbours |
| Focus hair, previous, next, number | Card of the loc in Two locs, "One single hair" | loc: one hair |
| Pull this hair, Pick in view | "Take it out and pull it", "Pick by hand", or drag any hair | loc: one hair |
| Released hairs | List in "One single hair" | loc: one hair |
| Grip percentage, number and slider | "Place of the grip" | loc: one hair |
| Bending model | "Bending model" | loc: one hair |
| Play release | "Let go and watch it fall" | loc: one hair |
| Regroup | "Put it back", also on the label of the hair | loc: one hair |
| Data of a hair | "Save this hair" | loc: one hair |
| What moves | Text in "One single hair" | loc: one hair |
| Next crossing | Page "Hairs that cross over": "Show the next one" | tests: crossings |
| Save projected crossings | Same page: "Save the list" | tests: crossings |
| Display (loose, bridge) | Same page: "Show two loose hairs", "Tie one strand over the part" | tests: crossings |
| Shadows | Card "What to show" | view: switches |
| Show crossing, show through the hair | Same page: "Show it through the hair" | tests: crossings |
| Loc ID | Menu, "Go to a loc" | loc: details |
| Neighbor | Card of the loc: "Neighbour", now in both views | loc: details |
| Focus root | "Zoom to its root" | loc: closer |
| Crown pair | Card "Head": "Choose the two locs at the crown" | head: where to look |
| Release pulls | Card "Tools": "Undo all pulls" | tools: pull a loc |
| Pull X01 | Page "Hairs that cross over": "Pull the test strand" | tests: crossings |
| Spread pair | Card "Tools", "Two locs against each other" | tools: two locs |
| Recenter | Card "Tools", "Turn or move the head": "Head to the middle" | tools: the head |
| Camera only during playback | No longer needed: dragging always moves only the camera, and "Turn the head" is a tool of its own | tools: the head |
| Tilt head, Move | "Turn the head" in the bar of real physics. Card "Tools", "Turn or move the head" | tools: the head |
| Orbit after moving the head | Put the tool down: X on its label, or Esc | tools: the head |
| Adjust this loc: values, clear, apply | Card of the loc: "Values of this loc only" | loc: own values |
| Show F01 and F02, Pull F01, Pull F02 | Page "Hairs that cross over" | tests: crossings |
| Release | Let go of the mouse. "Undo all pulls" frees everything | tools: pull a loc |
| Settle contact | Card "Tools", "Two locs against each other" | tools: two locs |
| Save last motion | Card "Tools", "Readings", or menu | files: motion |
| Trial plans | Page "Try many heads" | tests: many heads |
| Compare growth | Page "With and without care" | tests: with and without care |
| Swap baseline | "Change over", also in the menu | tests: change over to a kept case |
| What changes from trial to trial | Same name | tests: many heads |
| Lock settings, Unlock all | "Lock all", "Unlock all" | tests: many heads |
| Set baseline | "Keep this case", also in the menu | tests: change over to a kept case |
| Build 12 trials | "Make twelve trials" | tests: many heads |
| Save study | "Save these trials" | tests: many heads |
| Save existing, Rebuild & save, Cancel | A question before trials are saved that no longer fit the case | tests: many heads |
| Open saved trial, Rebuild, Cancel | A question before such a trial is opened | tests: many heads |
| Randomize growth | Card "Growth": "Let the same head grow differently" | growth: differences |
| Randomize unlocked | "Randomize" at the lower right | hair: randomize |
| Seed, copy | Card "Head": number of the head. Copies when clicked | head: shape |
| Close | Close the card | start: cards |

## The cards made with React

| Old control | Now | Test |
| --- | --- | --- |
| Growth stage and its lock | Card "Hair": stage | hair: stage |
| Length, diameter, number of locs, loose start | Card "Hair" | hair: sliders |
| Part pattern and its lock | Card "Hair", "Parting" | hair: parting |
| Gravity, stiffness, damping, density | Card "Tools" | tools: material |
| Number field, slider and lock of every setting | The same three on every setting, with a way back to the usual value | hair: sliders |
| Edit together (dialog), Apply once, Cancel, Close | Card "Hair": "Apply changes together", then "Apply" or "Drop them" at the bottom | hair: together |
| Growth duration | Time card, and the exact time | growth: time |
| Growth switches | Card "Growth" | growth: switches |
| Retwist, separation | Card "Growth", "Care on a certain day", and the track of the time card | growth: care |
| Rate and study presets | "Speed and number of hairs" | growth: speed |
| Growth plot, readout, ledger | "What has grown" | growth: what has grown |
| Published rates | "Compare with studies" | growth: what has grown |
| Spread sliders | "How the locs differ", "Differences between hairs and locs" | growth: differences |
| Head width and depth | Card "Head" | head: shape |

## Root contact

| Old control | Now | Test |
| --- | --- | --- |
| Compare with a control run | "Run it again without the press" | tests: root contact |
| Run contact trial, Cancel | "Press the two roots", "Cancel" | tests: root contact |
| Press and release: amount, friction, steps | "How hard and how long" | tests: root contact |
| Start, Hold, Release, Control | "Moment to show" | tests: root contact |
| Region | "Between which locs", the pressed locs and their neighbours first | tests: neighbours in groups |
| Search | "Find a hair by its name" | tests: root contact |
| Pair | List "Hairs that touch" | tests: root contact |
| Trace both hairs, Hide trace | "Show both hairs", "Hide them" | tests: root contact |
| How to read these results | "What this test assumes" | tests: root contact |
| Save trial data | "Save this test" | tests: root contact |
| Clear trial | "Close the test" | tests: root contact |

## Contacts across a parting

| Old control | Now | Test |
| --- | --- | --- |
| Scan contacts, Reset trial | "Scan this day", "Start over" | tests: parting |
| Site number, filter, Focus, Next, Hide marks | "Places over time": which places, "Show it" | tests: parting |
| Contact pair, Focus pair, Next pair, Track this site, Hide marks | List of places, "Show it" | tests: parting |
| Side, travel, limit | "Hair to pull" and two numbers | tests: parting |
| Pull one hair | "Pull" | tests: parting |
| Start, No grip, Before slip, Trial | "Moment to show" | tests: parting |
| Save trial | "Save this test" | tests: parting |
| What the test assumes | "What this test assumes" | tests: parting |
| Impose scan grips, Clear grips | "Stick all pairs together", "Remove all grips" | tests: parting |
| Hair, grip, load, limit | "Pull a whole bundle" | tests: parting |
| Pull in bundle, Remove load, Release one grip | "Pull this hair", "Take the load off", "Release this grip" | tests: parting |
| Focus group, Hide bundle marks | "Show the bundle" | tests: parting |

## Not in the old interface

| New | Where it is | Test |
| --- | --- | --- |
| Look from the left and from the right | Balls of the small axis figure, keys 4 and 5, menu | view: directions |
| The model stays in the middle of the screen, and the view never gets inside the head | By itself | view: the model stays in the middle |
| Turn the model with the small axis figure | Drag it | view: the axis figure turns the model |
| Real physics on and off, and what the hand can do meanwhile | Play button beside the time track, and the bar that comes with it | tools: real physics |
| What a control does, or why it can't be used right now | Rest the pointer on it, or reach it with Tab | hints: what opens on demand |
| What is being worked out, and how far it is, before new hair is shown | Card over the last picture, which lies blurred behind it | loader: new hair comes once, and as a whole |
| Light of a studio, a window, the sun or a camera flash | Card "What to show", menu | view: light |
| Only the picture, without any panel | M, card "What to show", menu. Esc or a tap brings the panels back | view: only the picture |
| Small phones, phones on their side, tablets and laptops | The bars, the cards and the view arrange themselves | sizes: every button can be reached |
| Find everything by name | Menu under "LocLab", Ctrl or ⌘ K. It opens with a short list, everything else comes by typing | start: help |
| A word while LocLab loads, and no floor before the head is there | The page itself | start: the first moments |
| Messages that never cover the head or a card | Lower right, on small screens over the row with the views | start: messages |
| Numbers with a decimal comma or with their unit, and a sentence when a number lies beyond a limit | Every number field | numbers: typing |
| Each typed number is one step of undo, arrow keys and Page keys change it | Every number field | numbers: one undo for each |
| A card that scrolls under a finger without moving a slider | Every slider on a touch screen | numbers: a finger that scrolls |
| Which settings "Randomize" leaves alone, and a way to unlock them | "Which?" in the message after "Randomize", menu "Locked settings" | hair: randomize |
| Mean length of the hair on the day shown | Line under the logo, also while time is dragged or runs | growth: the length of today |
| Hair that gets longer stays in the picture | By itself, unless one spot is looked at closely | view: longer hair stays in the picture |
| The highest pull of the last try | Label of the loc or hair that was pulled, until the next step | tools: the highest pull |
| A loc that is drawn over the head lies over the skin, right under the pointer | By itself | full: a loc from the side goes over the face |
| One short sentence says what something does, the rest waits behind "More" | Every tooltip, setting, switch and kind of care | hints: every kind of care |
| The same explanations by keyboard and for a screen reader | The name of a setting, or "More" | access: an explanation |
| Hairs that bend round when one looks from near | By itself, once the picture stands still. On a real graphics card also while it moves | picture: hairs bend round from near |
| A loc that comes so near that the picture cuts through it is full of hair | By itself | picture: a loc that the picture cuts through is full of hair |
| A loc beside the opened skin begins with its own hairs | By itself | window: a loc of real hairs begins with its own hairs |
| Two locs are looked at from where one sees both of them | "Go to a loc" in Two locs, and the first view | view: two locs beside each other |
| How many hairs the loc loses, while one pulls too hard | The label of the loc | tools: hairs lost |
| The name and the force of what is pulled, on a small screen | The bar at the top, while the finger pulls | tools: on a small screen the bar tells the force |
| The label of a pull goes as soon as the hand lets go | By itself | tools: letting go is heard at once |
| What the hand is missing when one drags a hair of the scalp without a tool | A message with the button for it | scalp: a click says what is missing |
| The names of the layers, by a click on the cut side of a piece of scalp | The cut side itself. A word at the pointer says so | under: a click on the cut side names its layers |
| The day before a care and the day itself | "Before" and "After" in its window | care: the day before, and the day itself |
| The same head once with its care and once without, in one table, and one press shows the other one | Page "With and without care", for locs of real hairs | tests: a head with and without care |
| One case to compare with, the same in every view | "Keep this case", "Change over", also in the menu | tests: the kept case in another view |
| The way to locs of real hairs where the older ones end: one retwist only, bare skin after months | Form of a retwist, card "Growth" | care: months without a retwist |
| Enter takes a number and adds nothing yet, and Esc closes the form before the card | Form of a care | care: the keys in its form |
| Changing to locs of real hairs where a care needs them | "Change to real hairs" in the list of care. It says that other locs come, with Undo | care: a wash needs locs of real hairs |
| One Esc for a window, also when a tip stands over it | Everywhere | access: one Esc for a window under a tip |
| Saving while the hair grows keeps the day on the screen | Menu "Save this case" | files: save while the hair grows |
| A file that was saved in the middle of a swing comes to rest when it is opened | Menu "Open a file…" | files: hair that still moves |
| Two tabs, each with its own case. The next visit begins with the one that was changed last | By itself | history: the last case of two tabs |
| A word when the browser keeps nothing | A message, once | faults: a browser that keeps nothing |
| The number of a head can be typed in | Card "Head", "Number of the head" | head: its number |
| Back to the very first head, by its name | Menu "Reset everything" | start: back to the very first head |
| Time runs on by itself | "Watch the hair grow", the first button behind the day | start: the day leads to growth |
| Another head after every start | "Randomize" | hair: another head after every start |
| What a care did, and why it did nothing | The message after it, and its line in the card | care: nothing came of it |
| Both halves of a loc that was split | "Show both halves" in the message | care: added hair and both halves of a loc |
| A saved picture with the head in the middle while a card is open | Menu "Save a picture" | files: picture beside a card |
| Locs of nothing but their own hairs, grown day by day | Card "Hair": "Real hairs only" | grown: switch |
| Their settings for the person, the hair, growth and care | Cards "Hair", "Head" and "Growth" | grown: every setting has a place |
| What such a loc is made of | Card of the loc | grown: what a loc says about itself |
| Which locs it has grown together with | Card of the loc, "Grown together with" | grown: locs that grow together |
| Their retwist days | Track of the time card | grown: retwists on the time track |
| Something done on a certain day, 43 kinds: washing, products, life, care, changes, hair and body | Card "Growth", "Care on a certain day", "Add". The six usual ones come first, the others lie in folds | care: every kind |
| Again and again, for ever or a number of times | Switch "Repeat" in the form. Small rings on the track of the time card | care: again and again |
| What is known about it, and who says so | Button "More" under the sentence of each kind | care: what is known about it |
| Two locs become one | "Combine locs", with the loc beside it | care: two locs become one |
| How many locs the head has on the day shown, when new parts have changed that | Card "Hair", below the number of locs | full: new parts change how many locs there are |
| A loc gets caught on something | "Snag", for the loc that is chosen | care: every kind |
| Its day, its place on the head and its values | The form that opens there | care: a day, a place and its values |
| Change it, take it off | Its line in the card, or its mark on the track of the time card | care: change it and take it off |
| The same for a day that was typed, or by its name | "Add care on this day…" in the exact time, menu | care: from the menu and from a typed time |
| What of it reaches a square of scalp | The same card in the view "Scalp" | care: on a square of scalp |
| A lock for every value of growth that "Randomize" changes | Cards "Growth" and "Head" | growth: locks |
| That wet hair looks dry in the picture | Card "Head", "Hair size and curl" | head: wet hair looks dry |
| Settings of the skin, the hair roots and the hand | Cards "Head" and "Tools" | head: every setting says where it comes from |
| Drag any hair that the pointer lies on | Tool "Pull a hair" in Two locs | tools: pull a hair |
| Hairs that came out or broke | Card "Tools" | tools: hairs lost |
| How far growing locs are, and a stop | The same card, with the day that all locs have reached. Esc and Space stop as well | grown: a long time shows how far it is, and can be stopped |
| A square of scalp with every single hair | Third tab, "Scalp" | scalp: first look |
| Pull one of these hairs | Drag it, the view starts with this tool. The label shows the force | scalp: pull a hair |
| Pull it out, and put it back | Drag further. "Put back" in the card "Tools" | scalp: pull it out |
| Where the square lies and how large it is | Card "Head": seven places, or an exact one | scalp: places |
| One hair of the square by its number | Card "Tools", "One single hair" | scalp: one hair by its number |
| Pluck one chosen hair of the square, or cut it to a length | "One single hair": "Pluck it", "Cut it to" | scalp: one hair by its number |
| The same for a hair of a loc | "One single hair" in the card of the loc | loc: pluck or cut one hair |
| Hair and growth of the square | Cards "Hair" and "Growth" | scalp: every setting has a place |
| What this view leaves out | Card "Hair", "What is left out here" | scalp: what is left out |
| The scalp cut open under a loc, in the middle of the view or at the edge of a piece: every layer down to the bone, with the roots | Switch "Look under the skin" in "What to show", button on the label and in the card of a loc, menu | under: every way in and out |
| The name of every layer, its thickness, what it does, and a line to it | The card "Under the skin" beside the picture | under: names, lines and words |
| Nothing hangs in front of the opening, and it stays while a loc is pulled | The same look | window: cut open under a loc at the side |
| Its names come together with the picture that shows what they name, and the view stays there | The same look | under: the opening lies free when its names come |
| The root of a loc from a side where nothing hangs over it. What still would is cut off in the picture, and the label says so | "Zoom to its root" | full: the root of a loc lies free |
| A label that hides neither the face nor the loc it is about | By itself | full: the label of a loc leaves the face free |
| The label waits where a loc that was let go will hang | By itself | tools: the label waits where the loc will hang |
| Long locs without a dark line at the height of the floor | By itself | full: the floor lies behind the hair |
| The same while a loc is pulled or the hair gets another length | The window stays where it is | window: it stays open while a loc is pulled and while the hair gets another length |
| The same where the middle of the view lies | Without a chosen loc | window: in the middle of the view, and only on the full head |
| What is shown from close by lies in the part that no card covers | "Show the next one" in "Hairs that cross over", "Zoom to its root", "Show the whole loc", "Look under the skin" | tests: a hair that crosses over lies beside the card |
| The neighbour of the chosen loc, lit up a little | The full head, while the card of a loc is open | full: neighbours |
| The label of a hair that was let go keeps away from the hand | The label beside the hair | scalp: the label keeps away from the hand |
| A loc without a single hair | Its card and the card "Growth" say that no hair is left | care: a loc without a single hair |
| What the cards "Tools" and "Hair" can do, by its name | Menu: "Undo all pulls", "Back to rest", "Put lost hairs back", "Let the hair hang", "Push locs apart…". What can't be used right now says why | tools: by name |
| Real physics off brings every loc back to rest within moments | The same button, switch or key | tools: physics off means still |
| The card makes room for the hair once a tool was chosen, on a small screen | By itself | tools: the card makes room for the hand |
| A jump of many years, step by step, and "Cancel" is heard in each of them | "Cancel" in the loader, or Esc | loader: a jump of decades |
| A view or a file that takes long can be given up | The same | loader: a view that takes long can be given up |
| A long change taken back while it is worked out | "Cancel" in the loader after 4 seconds, or Esc | loader: what takes long can be taken back |
| Two locs of real hairs come together with their piece of scalp | By itself | full: two locs come together with their scalp |
| The picture keeps its proportions while the window changes its size | By itself | picture: in proportion while the window changes |
| A word when the graphics card stops, and no second error after it | A message | faults: the graphics card stops |
| A mistyped address opens LocLab | By itself | start: a mistyped address |
| A message on a touch screen goes by itself, also where the finger was last | By itself | sizes: a message goes by itself |
| A double click means one thing. What comes to lie under the pointer with the first press is not hit by the second | Every button, list and form | start: a double click means one thing |
| A loc lights up and has its label as soon as a hand presses on it | "Pull a loc" | tools: a loc is taken at once |
| Cut a loc with scissors: a line shows where, and the force is told | "Cut a loc" in the card Tools and in the menu, or C | tools: cut a loc |
| Scissors while the hair moves | "Cut a loc" in the bar for real physics | tools: scissors while physics is on |
| A cut loc in the other views | By itself | full: cut a loc |
| What the habits of the head do already | A line in the form of a wash, a retwist or an interlocking | care: what the habits do already |
| A card that is open before its case is there shows the values of that case | By itself | start: a card before the case is there |
| Take back and redo steps of every view in the order in which they were made | The same two buttons and keys. The view changes when the step can only be seen in another one | history: steps of all views |
| A case stays when the page is loaded again, also with its pulled hairs | By itself. Back and Forward of the browser go through the views | history: reload and the browser’s Back |
| The case of the visit before | Menu "Open your last case" | faults: a case that LocLab breaks on |
| Take back a file that was opened in another view | One step, with the view it was opened from | history: files of another view |
| Stop the picture that is being saved | "Cancel" in the line above the time card | faults: one head |
| A case of real hairs from another version keeps its settings and its care, and its locs are grown anew | Menu "Open a file…", with a message | files: real hairs from an earlier version |
| A file from a newer LocLab says so | The same | files: from a newer LocLab |
| A file that is opened while the hair grows stays on its own day | The same | files: opened while the hair grows |
| A case that was saved with a turned head opens upright and says so | The same | files: a turned head |
| The loader keeps its shape with a file name of any length | The same | loader: a file with a long name |
| A view can be left at any moment, also while its first locs still grow | The tabs of the views | grown: a view that is left while it opens |
| Back from real hairs while a loc is on screen that only they can make | Card "Hair", "Real hairs only" | grown: off with half of a split loc on screen |
| Files that are damaged | A sentence says so, and nothing changes | faults: damaged files |
| Parts of LocLab that stop or do not arrive | They are started again. When that does not help, a message says what is missing | faults: a worker that does not arrive |
