# The food layer rebuilt from OSM: the list, the proposed places, and the honest count

## 1. Where the list comes from now

The CSV is gone, so the list is rebuilt from OpenStreetMap over the build's own square, and it
can be rebuilt again tomorrow because it is four numbers and a URL.

```
bbox   lat 19.052956 .. 19.071044    lon 72.824996 .. 72.844004
query  https://api.openstreetmap.org/api/0.6/map?bbox=72.824996,19.052956,72.844004,19.071044
```
The bbox is the payload's +/-1000 m bounds inverted through the build's own transform
(`x = 105216.8567948022*lon - 0.1833753099*lat - 7663413.6617`, and the matching line for z).
7.3 MB, 25,303 nodes, 3.6 s.

**171 named eat-and-drink places inside the square** (amenity restaurant, cafe, fast_food,
ice_cream, bakery, food_court). 16 of them are the armed doors under OSM's spelling, and 12 are
global chains, which leaves **143 candidates**. The full 171 with coordinates and street
assignments is `osm-places-171.json`; the list below is `proposed-46.json`, which now holds 43
places and three removed ones with their reasons.

## 2. What grounding already broke, before a single dish was written

- **Pali Bhavan has left Bandra.** The Indian Express (Oct 2026) reports it relocated after 12
  years to the Eros building at Churchgate. It was on my first list and it is now off it —
  https://indianexpress.com/article/cities/mumbai/new-pali-bhavan-eros-building-bandra-10925507/.
  Replaced by Tibb's Frankie on the same street.
- **Punjab Sweet House** now appears in listings as **Lashkara by Punjab Sweet House** (District,
  Tripadvisor). Needs confirming against its fascia before either name goes on a plate.
- **Joseph's Tandoori Chicken** is listed on Zomato as **Joseph's Tandoori Kitchen**. Same.

That is the point of doing this in this order: two of the three findings are about the list, not
about a dish, and the CSV would have hidden both.

## 3. Grounding: the count, and one line for every place

**Examined 33, grounded 5, empty 28, not yet examined 13.**

Three entries have since been removed from the list: Haji Ali Juice Centre (closed), Dakshin (no
Bandra address I can stand behind), Ranjeet bhelwala (a cart, no door). The list is 43. The file
keeps the name `proposed-46.json` because the studio's instruction refers to it by that name; it
holds 43.

The bar: the place's own site or its own words. A listicle is not a source and neither is an aggregator quoting another aggregator.
Zomato and Swiggy render menus in JavaScript and return a shell to `web_fetch`, so they cannot
answer at all.

### Grounded (5)

| place | dish | source, in the place's own words |
|---|---|---|
| Jaihind Lunch Home | prawns ghee roast with appam | jaihindlunchhome.com/hill-road/ — "Must try: Chicken/Prawns Ghee Roast with Appam, Stuff Bombill, Agri Prawns…" |
| Khane Khas | Balti Murgh | khanekhas.com/khane-khas-food-gallery/ — "Balti Murgh — SALAN" |
| Jai Jawan | Punjabi fish and prawns fry | jaijawanfoods.com/ — "Punjabi Fish And Prawns Fry" |
| Papa Pancho Da Dhaba | Pindi chicken | papapancho.com/info.html — "main courses like Pindi Chicken, Mutton Rasedar, Baingan Bharta…" |
| Lucky | biryani | luckyhotels.in/ — "the deliciously flavored saffron colored rice cooked with meats: The Biryani" |

### Empty, and why (28)

| place | what I looked at, and why it is empty |
|---|---|
| A1 Bakery | no own site; only Zomato and a directory |
| Kobe Sizzlers | no Bandra site — kobesizzlers.co.uk and .ca are the UK and Canada franchises |
| Seefah | no own site; Eater and magicpin only |
| Snack Shack | no own site; Zomato and Swiggy only |
| Jhelum | no own site; Zomato and a travel directory only |
| Punjab Sweet House | listings only; also now trading as "Lashkara by Punjab Sweet House" — needs the fascia |
| Woodside Inn | no own site; Zomato only |
| Bombay Salad Co. | own site is JavaScript-only, 194 characters of shell, no menu text |
| Dakshin | no own site; listicles only |
| Miya Kebabs | own site (miyakebabs.in) is a brand story; says "signature kebabs", names no dish |
| Haji Ali Juice Centre | hajialijuicecentre.in is now a casino spam page, not the shop — the domain is lost |
| China Gate | own page carries food photographs with no dish names in text |
| Aromas Cafe & Bistro | own site is a chain brand story; no dish named |
| Mini Punjab | minipunjab.com is a catering business, not this restaurant |
| Salim's Shahi Sigdi | no own site; Zomato only |
| Suzette | own site is brand story; mentions croissants only as a photograph caption |
| La Loca Maria | own site is JavaScript-only, 213 characters |
| Joseph's Tandoori Chicken | no own site; Zomato lists it as "Joseph's Tandoori Kitchen" |
| The Coconut Boy | brand page on its group site; no dish named |
| Sigdi | magicpin only |
| Kepchaki Momo | Zomato and Swiggy only |
| Rajasthan Restaurant | Justdial only |
| Sheetal Bukhara | own site is 456 characters of shell, no dish text |
| Candies | own site is an image gallery, no dish text |
| Izumi | Zomato only |
| House of Koobideh | Zomato only |
| Arbab | own site (arbabindia.in) names no dish |
| Bastian Amma Kai | own brand page names no dish |

### Not yet examined (13)

Joshh - Indian Street Eats, Ratnagiri Coastal Bar, Balaji Restaurant, Jimme's Kitchen, Perfect
Juice Centre & Snacks, Subko Speciality Coffee Roasters and Bakehouse, Shawarma House, 5 Spice,
Ranjeet bhelwala, Habibis, Swagat Tea Junction, Sanjay Vada Pav, Tibb's Frankie.

### Findings that are not dishes

- **Pali Bhavan has left Bandra** — relocated after 12 years to the Eros building, Churchgate
  (Indian Express, Oct 2026). Removed from the list.
- **hajialijuicecentre.in is a casino page.** Whatever it was, it is not the juice centre now.
- **Lucky is "Since 1938" on Hill Road** per its own site and Zomato, while my street assignment
  from OSM put it on SV Road. The street needs fixing before the card does.
- **Punjab Sweet House** lists as "Lashkara by Punjab Sweet House"; **Joseph's Tandoori Chicken**
  as "Joseph's Tandoori Kitchen". Both need the fascia before either name ships.

## 4. The proposed list

Chosen by what a person walking these streets would eat at — street counters, bakeries, lunch
homes and neighbourhood sit-downs — spread over 20 streets, weighted to the streets that have no
armed door on them.

| # | place | street | type | why it is on the list |
|---|---|---|---|---|
| 1 | Jaihind Lunch Home | Hill Road | restaurant | the seafood lunch home Bandra eats bombil fry at, on the Hill Road stretch the album already walks |
| 2 | A1 Bakery | Hill Road | cafe | an old-style bakery counter on Hill Road, the street's everyday bread and cake stop |
| 3 | Kobe Sizzlers | Hill Road | restaurant | the sizzler house on Hill Road, a sit-down that has been on this stretch for decades |
| 4 | Seefah | Hill Road | restaurant | Thai-Asian on Hill Road, the only one of its kind on that stretch |
| 5 | Snack Shack | Dr. BR Ambedkar Road | restaurant | the late-night sandwich and roll counter, the one everybody walks past |
| 6 | Tibb's Frankie | Dr. BR Ambedkar Road | fast_food | the frankie counter on Pali Naka, the roll people eat standing up |
| 7 | Jhelum | Dr. BR Ambedkar Road | restaurant | the old Pali Naka restaurant, a Bandra name for decades |
| 8 | Punjab Sweet House | Dr. BR Ambedkar Road | fast_food | sweet shop and chole bhature counter, the everyday vegetarian stop on that stretch |
| 9 | Woodside Inn | Dr. BR Ambedkar Road | restaurant | the gastropub at Pali Naka, the sit-down end of that street |
| 10 | Bombay Salad Co. | 16th Road | restaurant | the salad counter on 16th Road, the light option on a street of six armed doors |
| 11 | ~~Dakshin~~ REMOVED | 16th Road | restaurant | no Dakshin exists in Bandra that I can find; the only one in Mumbai is ITC Grand Central's in Parel. The OSM node is either gone or trading under another name. |
| 12 | Miya Kebabs | 16th Road | restaurant | the kebab counter on 16th Road, street food rather than a table |
| 13 | ~~Haji Ali Juice Centre~~ REMOVED | 16th Road | ice_cream | the Bandra branch is marked Permanently Closed on Zomato. The famous juice centre is at Haji Ali, not here. |
| 14 | China Gate | Waterfield Road | restaurant | the Chinese restaurant on Waterfield, the sit-down on a street with two armed doors |
| 15 | Jai Jawan | Waterfield Road | restaurant | the Punjabi street-food counter, one of the reasons people walk Waterfield |
| 16 | Aromas Cafe & Bistro | Waterfield Road | restaurant | the all-day cafe on Waterfield, the coffee end of that street |
| 17 | Khane Khas | 33rd Road | restaurant | the Punjabi kitchen on 33rd Road, the everyday sit-down on that street |
| 18 | Mini Punjab | 33rd Road | restaurant | the Punjabi restaurant on 33rd Road, the other end of the same trade |
| 19 | Salim's Shahi Sigdi | 33rd Road | restaurant | Mughlai kebabs and sigdi on 33rd Road, the street-food counter of that stretch |
| 20 | Papa Pancho Da Dhaba | St. John Street | restaurant | the Punjabi dhaba on St. John Street, a Bandra name for a family dinner |
| 21 | Suzette | St. John Street | restaurant | the crepe and cafe place on St. John Street, the brunch end of the street |
| 22 | La Loca Maria | St. John Street | restaurant | Spanish on St. John Street, the only one on that stretch |
| 23 | Joseph's Tandoori Chicken | 29th Road | restaurant | the tandoori chicken counter on 29th Road, a Bandra name people drive to |
| 24 | The Coconut Boy | 29th Road | restaurant | Goan on 29th Road, the seafood-plate end of that street |
| 25 | Sigdi | 29th Road | restaurant | Mughlai on 29th Road, the sit-down beside Joseph's |
| 26 | Joshh - Indian Street Eats | Gurunanak Marg | fast_food | street eats on Gurunanak Marg, the counter beside the one armed door on that street |
| 27 | Ratnagiri Coastal Bar | Gurunanak Marg | restaurant | coastal seafood on Gurunanak Marg, the only seafood room on that street |
| 28 | Balaji Restaurant | St Peter's Road | restaurant | the vegetarian restaurant on St Peter's Road, the everyday sit-down there |
| 29 | Jimme's Kitchen | St Peter's Road | restaurant | Chinese on St Peter's Road, the takeaway of that stretch |
| 30 | Kepchaki Momo | Waroda Road | fast_food | the momo counter on Waroda Road, street food with no armed door anywhere near it |
| 31 | Perfect Juice Centre & Snacks | Waroda Road | fast_food | the juice and snack counter on Waroda Road, the other everyday stop on that street |
| 32 | Subko Speciality Coffee Roasters | Chapel Road | cafe | the coffee roastery on Chapel Road, the one place on that street people seek out |
| 33 | Shawarma House | Chapel Road | fast_food | the shawarma counter on Chapel Road, the late-night eat there |
| 34 | Lucky | Swami Vivekanand Road | restaurant | the old biryani and kebab restaurant on SV Road, a Bandra name of long standing |
| 35 | Rajasthan Restaurant | Swami Vivekanand Road | restaurant | the Rajasthani thali room on SV Road, the sit-down beside it |
| 36 | Sheetal Bukhara | PD Hinduja Road (Khar Pali Road) | restaurant | the Bukhara-style tandoor room on Khar Pali Road, the north end of the walk |
| 37 | 5 Spice | PD Hinduja Road (Khar Pali Road) | restaurant | Chinese on Khar Pali Road, the other sit-down on that stretch |
| 38 | Candies | St. Andrews Road Extension | cafe | the Bandra cafe everybody has sat in, sandwiches and cold coffee |
| 39 | ~~Ranjeet bhelwala~~ REMOVED | St. Andrews Road Extension | fast_food | a street food cart by its own OSM description: no door, no fixed point, no name to verify. |
| 40 | House of Koobideh | 30th Road | restaurant | the koobideh kebab house on 30th Road, the grill room of that street |
| 41 | Habibis | 30th Road | restaurant | Mughlai on 30th Road, the counter beside it |
| 42 | Izumi | 24th Road | restaurant | Japanese on 24th Road, the only one on a street that already has two armed doors |
| 43 | Swagat Tea Junction | Bandra Station Road | fast_food | the tea stall by the station, the first and last thing a commuter drinks |
| 44 | Sanjay Vada Pav | Kherwadi Road | fast_food | the vada pav stand, the cheapest eat in the square and the one most people have had |
| 45 | Arbab | 28th Road | restaurant | Lebanese on 28th Road, the only one on that street |
| 46 | Bastian Amma Kai | PG Kher Marg | restaurant | the South Indian room from the Bastian group, the newest name on that street |

## 5. What the next pass does, per place

1. The place's own site, looking for a menu or a signature dish page.
2. Its own posts, where the site has no menu.
3. Nothing else. If neither names a dish, the line stays empty and the file records what was
   looked at, so the next attempt starts where this one stopped rather than from the beginning.

The list of what to check is in `proposed-46.json` with each place's OSM id, so the work is
resumable and the coverage is countable at any point.

## 3b. Domain sweep over all 171

The 171 rows carry no website tag. The ODbL pull gave name, coordinates, cuisine and street; the
domain for each place had to be found, one search per place, and only 73 of 171 have one that
belongs to the business itself.

| bucket | count | what it is |
|---|---|---|
| no own domain | 98 | the top five results are Zomato, Swiggy, Justdial, Tripadvisor or a blog. No domain exists to rot. |
| clean | 69 | own domain answers, still the same business. |
| alive, unreadable | 3 | HTTP 200, JavaScript shell, no text to judge: bombaysaladco.com, shreesagarbandra.com, lalocamaria.in. |
| dead | 1 | vietnommumbai.com — SSL handshake fails, no page. |
| repurposed | 1 | hajialijuicecentre.in — now a casino page, nothing to do with the juice centre. Found by hand; a search for "Haji Ali Juice Centre" no longer returns it at all. |
| renamed | 2 | listing-level only, see below. |

Renamed, both names as they appear now:

- Punjab Sweet House → **Lashkara by Punjab Sweet House**. Own site punjabsweethouse.net still says
  the old name; the new name is on the Zomato listing.
- Joseph's Tandoori Chicken → **Joseph's Tandoori Kitchen**. No own site; the new name is on the
  Zomato listing.

Neither rename is confirmed by the place's own words, so both are recorded with their source
rather than overwritten.

Two more findings from the sweep:

- **Greenr Cafe**: own site's contact block lists Vasant Vihar, Delhi only. No Bandra address
  anywhere on it. Either the Bandra outlet has closed or the site never carried it.
- **Hotel Sahil**: thesahilhotel.com is a four-star hotel in Mumbai Central, not the Bandra lodge.
  The domain does not belong to this place.

Also: **Lucky** is "Since 1938, Hill Road" by its own site. The OSM node sits on the SV Road /
Hill Road corner (13.3 m from the SV Road centreline, 19.4 m from Hill Road), so the street
follows the shop's address, not the nearest centreline.
