# The food layer rebuilt from OSM: the list, the proposed 46, and the honest count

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
assignments is `osm-places-171.json`; the 46 below is `proposed-46.json`.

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

## 3. What is grounded, and why the rest is not

Zomato and Swiggy render their menus in JavaScript. `web_fetch` returns the header, the ratings
and the address and **no dish list at all** — Kobe Sizzlers came back as 370 characters of shell
and Jaihind Lunch Home as 344. So a menu on those platforms cannot be quoted from here, and
grounding has to come from the place's own site or its own posts. Most own sites are brand-story
pages or image galleries with no dish text at all (Suzette, Candies, China Gate), which is why
the yield is low rather than fast.

**Grounded: 4 of 46.**

| place | dish | source |
|---|---|---|
| Jaihind Lunch Home | prawns ghee roast with appam | jaihindlunchhome.com/hill-road/ — the shop's own "Must try" list: "Chicken/Prawns Ghee Roast with Appam, Stuff Bombill, Agri Prawns, Lapeta Kebab…" |
| Khane Khas | Balti Murgh | khanekhas.com/khane-khas-food-gallery/ — own food gallery, "Balti Murgh — SALAN" |
| Jai Jawan | Punjabi fish and prawns fry | jaijawanfoods.com/ — own site, "Punjabi Fish And Prawns Fry" |
| Papa Pancho Da Dhaba | Pindi chicken | papapancho.com/info.html — own site, "main courses like Pindi Chicken, Mutton Rasedar, Baingan Bharta, Rajma Chawal" |

**Empty: 42.** Not because they have no dish; because no source I can quote names one yet. Each
stays empty until it does, and the file records what was looked at so the next pass starts where
this one stopped.

## 4. The proposed 46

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
| 11 | Dakshin | 16th Road | restaurant | South Indian on 16th Road, the breakfast and thali end of the street |
| 12 | Miya Kebabs | 16th Road | restaurant | the kebab counter on 16th Road, street food rather than a table |
| 13 | Haji Ali Juice Centre | 16th Road | ice_cream | the juice and falooda counter, a Bandra name with a branch on 16th Road |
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
| 39 | Ranjeet bhelwala | St. Andrews Road Extension | fast_food | the bhel cart on the same stretch, street food at its most literal |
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
