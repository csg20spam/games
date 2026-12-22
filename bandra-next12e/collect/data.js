/* collection data, verbatim from collection-v24-tile.json (v24 cut at +-1000 m, 22 Dec 2026).
   Never hand-edited. Everything the collection knows is derived from this object;
   no count in the code is written down by hand. */

export const COLLECTION = {
 "schema": "collection/v2",
 "generated_from": {
  "places": "bandra_places_v24-3b919fe6.json",
  "rows": 271,
  "tile_half_m": 1000,
  "rows_in_tile": 191
 },
 "counts": {
  "boards": 191,
  "cards": 93,
  "hunts": 6,
  "background": 92,
  "collectable": 99,
  "streets_with_cards": 31,
  "stamp_streets": 9,
  "cards_on_stamp_streets": 62,
  "threshold_total": 41,
  "lane_find_cards": 31
 },
 "streets": [
  {
   "street_id": "hill-road",
   "street": "Hill Road",
   "aliases": [],
   "card_count": 11,
   "threshold": 7,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-002",
    "BDR-004",
    "BDR-015",
    "BDR-035",
    "BDR-040",
    "BDR-046",
    "BDR-047",
    "BDR-048",
    "BDR-050",
    "BDR-085",
    "BDR-086"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Hill Road",
    "total": 11,
    "needed": 7
   }
  },
  {
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "aliases": [],
   "card_count": 11,
   "threshold": 7,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-023",
    "BDR-152",
    "BDR-180",
    "BDR-182",
    "BDR-239",
    "BDR-242",
    "BDR-258",
    "BDR-260",
    "BDR-261",
    "BDR-267",
    "BDR-270"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Padmashree Mohammed Rafi Marg (16th Road)",
    "total": 11,
    "needed": 7
   }
  },
  {
   "street_id": "linking-road",
   "street": "Linking Road",
   "aliases": [],
   "card_count": 7,
   "threshold": 5,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-033",
    "BDR-034",
    "BDR-055",
    "BDR-067",
    "BDR-068",
    "BDR-094",
    "BDR-098"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Linking Road",
    "total": 7,
    "needed": 5
   }
  },
  {
   "street_id": "swami-vivekanand-road",
   "street": "Swami Vivekanand Road",
   "aliases": [],
   "card_count": 7,
   "threshold": 5,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-001",
    "BDR-039",
    "BDR-063",
    "BDR-064",
    "BDR-069",
    "BDR-071",
    "BDR-078"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Swami Vivekanand Road",
    "total": 7,
    "needed": 5
   }
  },
  {
   "street_id": "29th-road",
   "street": "29th Road",
   "aliases": [],
   "card_count": 6,
   "threshold": 4,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-018",
    "BDR-110",
    "BDR-112",
    "BDR-163",
    "BDR-166",
    "BDR-172"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "29th Road",
    "total": 6,
    "needed": 4
   }
  },
  {
   "street_id": "30th-road",
   "street": "30th Road",
   "aliases": [],
   "card_count": 6,
   "threshold": 4,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-107",
    "BDR-108",
    "BDR-169",
    "BDR-175",
    "BDR-185",
    "BDR-186"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "30th Road",
    "total": 6,
    "needed": 4
   }
  },
  {
   "street_id": "24th-road",
   "street": "24th Road",
   "aliases": [],
   "card_count": 5,
   "threshold": 3,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-017",
    "BDR-103",
    "BDR-127",
    "BDR-134",
    "BDR-179"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "24th Road",
    "total": 5,
    "needed": 3
   }
  },
  {
   "street_id": "waterfield-road",
   "street": "Waterfield Road",
   "aliases": [],
   "card_count": 5,
   "threshold": 3,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-011",
    "BDR-070",
    "BDR-079",
    "BDR-119",
    "BDR-125"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Waterfield Road",
    "total": 5,
    "needed": 3
   }
  },
  {
   "street_id": "bazar-road",
   "street": "Bazar Road",
   "aliases": [],
   "card_count": 4,
   "threshold": 3,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-073",
    "BDR-080",
    "BDR-083",
    "BDR-084"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Bazar Road",
    "total": 4,
    "needed": 3
   }
  }
 ],
 "hidden_eight": {
  "count": 6,
  "ids": [
   "BDR-005",
   "BDR-006",
   "BDR-007",
   "BDR-008",
   "BDR-027",
   "BDR-028"
  ],
  "cards": [
   {
    "id": "BDR-005",
    "display_name": "Gigi",
    "street": "14th Road",
    "street_id": "14th-road",
    "at": [
     -203.1,
     -380.4
    ],
    "pin_radius_m": 150,
    "mark": "dhoondh ke mila",
    "cue_ids": [
     "hunt-BDR-005-cue-1",
     "hunt-BDR-005-cue-2",
     "hunt-BDR-005-cue-3"
    ],
    "dish": "gnocchi",
    "caption": ""
   },
   {
    "id": "BDR-006",
    "display_name": "Mav's",
    "street": "Waroda Road",
    "street_id": "waroda-road",
    "at": [
     -638,
     872.5
    ],
    "pin_radius_m": 150,
    "mark": "dhoondh ke mila",
    "cue_ids": [
     "hunt-BDR-006-cue-1",
     "hunt-BDR-006-cue-2",
     "hunt-BDR-006-cue-3"
    ],
    "dish": "sandwiches",
    "caption": ""
   },
   {
    "id": "BDR-007",
    "display_name": "Mizu Izakaya",
    "street": "14th Road",
    "street_id": "14th-road",
    "at": [
     -204.4,
     -354
    ],
    "pin_radius_m": 150,
    "mark": "dhoondh ke mila",
    "cue_ids": [
     "hunt-BDR-007-cue-1",
     "hunt-BDR-007-cue-2",
     "hunt-BDR-007-cue-3"
    ],
    "dish": "sushi",
    "caption": ""
   },
   {
    "id": "BDR-008",
    "display_name": "Papa's",
    "street": "Waroda Road",
    "street_id": "waroda-road",
    "at": [
     -815.4,
     896.8
    ],
    "pin_radius_m": 150,
    "mark": "dhoondh ke mila",
    "cue_ids": [
     "hunt-BDR-008-cue-1",
     "hunt-BDR-008-cue-2",
     "hunt-BDR-008-cue-3"
    ],
    "dish": "thayir sadam with caviar",
    "caption": ""
   },
   {
    "id": "BDR-027",
    "display_name": "Tharu Sweets Mukhi Bhandar",
    "street": "Khar Pali Road",
    "street_id": "khar-pali-road",
    "at": [
     -235.5,
     -679.5
    ],
    "pin_radius_m": 150,
    "mark": "dhoondh ke mila",
    "cue_ids": [
     "hunt-BDR-027-cue-1",
     "hunt-BDR-027-cue-2",
     "hunt-BDR-027-cue-3"
    ],
    "dish": "mithai",
    "caption": ""
   },
   {
    "id": "BDR-028",
    "display_name": "Kari Apla",
    "street": "Khar Pali Road",
    "street_id": "khar-pali-road",
    "at": [
     -223.1,
     -661.2
    ],
    "pin_radius_m": 150,
    "mark": "dhoondh ke mila",
    "cue_ids": [
     "hunt-BDR-028-cue-1",
     "hunt-BDR-028-cue-2",
     "hunt-BDR-028-cue-3"
    ],
    "dish": "coastal thali",
    "caption": ""
   }
  ]
 },
 "cues": [
  {
   "id": "BDR-005-cue-1",
   "hunt_id": "BDR-005",
   "index": 1,
   "kind": "audio",
   "anchor": "above",
   "radius_m": 60,
   "line": "Upar se awaaz.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-005-cue-2",
   "hunt_id": "BDR-005",
   "index": 2,
   "kind": "visual",
   "anchor": "above",
   "radius_m": 40,
   "line": "Upar dekho, khidki.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-005-cue-3",
   "hunt_id": "BDR-005",
   "index": 3,
   "kind": "ambient",
   "anchor": "lane bend",
   "radius_m": 80,
   "line": "Mod pe bheed.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-006-cue-1",
   "hunt_id": "BDR-006",
   "index": 1,
   "kind": "audio",
   "anchor": "above",
   "radius_m": 60,
   "line": "Upar se awaaz.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-006-cue-2",
   "hunt_id": "BDR-006",
   "index": 2,
   "kind": "visual",
   "anchor": "above",
   "radius_m": 40,
   "line": "Upar dekho, khidki.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-006-cue-3",
   "hunt_id": "BDR-006",
   "index": 3,
   "kind": "ambient",
   "anchor": "lane bend",
   "radius_m": 80,
   "line": "Mod pe bheed.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-007-cue-1",
   "hunt_id": "BDR-007",
   "index": 1,
   "kind": "audio",
   "anchor": "above",
   "radius_m": 60,
   "line": "Upar se awaaz.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-007-cue-2",
   "hunt_id": "BDR-007",
   "index": 2,
   "kind": "visual",
   "anchor": "above",
   "radius_m": 40,
   "line": "Upar dekho, khidki.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-007-cue-3",
   "hunt_id": "BDR-007",
   "index": 3,
   "kind": "ambient",
   "anchor": "lane bend",
   "radius_m": 80,
   "line": "Mod pe bheed.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-008-cue-1",
   "hunt_id": "BDR-008",
   "index": 1,
   "kind": "audio",
   "anchor": "above",
   "radius_m": 60,
   "line": "Upar se awaaz.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-008-cue-2",
   "hunt_id": "BDR-008",
   "index": 2,
   "kind": "visual",
   "anchor": "above",
   "radius_m": 40,
   "line": "Upar dekho, khidki.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-008-cue-3",
   "hunt_id": "BDR-008",
   "index": 3,
   "kind": "ambient",
   "anchor": "lane bend",
   "radius_m": 80,
   "line": "Mod pe bheed.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-027-cue-1",
   "hunt_id": "BDR-027",
   "index": 1,
   "kind": "audio",
   "anchor": "above",
   "radius_m": 60,
   "line": "Upar se awaaz.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-027-cue-2",
   "hunt_id": "BDR-027",
   "index": 2,
   "kind": "visual",
   "anchor": "above",
   "radius_m": 40,
   "line": "Upar dekho, khidki.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-027-cue-3",
   "hunt_id": "BDR-027",
   "index": 3,
   "kind": "ambient",
   "anchor": "lane bend",
   "radius_m": 80,
   "line": "Mod pe bheed.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-028-cue-1",
   "hunt_id": "BDR-028",
   "index": 1,
   "kind": "audio",
   "anchor": "above",
   "radius_m": 60,
   "line": "Upar se awaaz.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-028-cue-2",
   "hunt_id": "BDR-028",
   "index": 2,
   "kind": "visual",
   "anchor": "above",
   "radius_m": 40,
   "line": "Upar dekho, khidki.",
   "subtitle_once": true,
   "ends_hunt": false
  },
  {
   "id": "BDR-028-cue-3",
   "hunt_id": "BDR-028",
   "index": 3,
   "kind": "ambient",
   "anchor": "lane bend",
   "radius_m": 80,
   "line": "Mod pe bheed.",
   "subtitle_once": true,
   "ends_hunt": false
  }
 ],
 "cards": {
  "BDR-001": {
   "display_name": "Lucky Restaurant",
   "street": "Swami Vivekanand Road",
   "street_id": "swami-vivekanand-road",
   "short_street": "SV Road",
   "set": "street",
   "stamp_street": "swami-vivekanand-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "biryani",
   "caption": "Biryani, kabab, aur raat."
  },
  "BDR-002": {
   "display_name": "Jai Hind Lunch Home",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "fish thali",
   "caption": "Bombil fry, aur chawal jo khatam ho jate hain."
  },
  "BDR-004": {
   "display_name": "Elco Pani Puri",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "pani puri",
   "caption": "Plate ek haath mein, himmat doosre mein."
  },
  "BDR-011": {
   "display_name": "China Gate",
   "street": "Waterfield Road",
   "street_id": "waterfield-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "waterfield-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "chilli chicken",
   "caption": "Chilli chicken ka sauce shirt pe reh jata hai."
  },
  "BDR-015": {
   "display_name": "Seefah",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "papaya salad",
   "caption": "Papaya salad. Mirchi ka count dekh lo."
  },
  "BDR-017": {
   "display_name": "Izumi",
   "street": "24th Road",
   "street_id": "24th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "24th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "sushi",
   "caption": "Sushi, aur wasabi apni marzi se."
  },
  "BDR-018": {
   "display_name": "La Loca Maria",
   "street": "29th Road",
   "street_id": "29th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "29th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "paella",
   "caption": "Paella, aur ek accent jo Bandra traffic mein zinda hai."
  },
  "BDR-019": {
   "display_name": "Veronica's",
   "street": "Veronica Street",
   "street_id": "veronica-street",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "sandwich",
   "caption": "Is gali ka sandwich gali se zyada mashhoor."
  },
  "BDR-020": {
   "display_name": "Pali Bhavan",
   "street": "Dr Ambedkar Road, Bandra West",
   "street_id": "dr-ambedkar-road-bandra-west",
   "short_street": "Ambedkar Road",
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "modern Indian plates",
   "caption": "Bungalow mein khana. Seedhi chadh ke."
  },
  "BDR-022": {
   "display_name": "Punjab Sweet House",
   "street": "Dr B.R Ambedkar Road, Bandra West",
   "street_id": "dr-b-r-ambedkar-road-bandra-west",
   "short_street": "Ambedkar Road",
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "samosa",
   "caption": "Samosa garam, mithai ghar ke liye."
  },
  "BDR-023": {
   "display_name": "Bombay Salad Company",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "salad bowls",
   "caption": "Bandra mein salad bar. Himmat ki baat hai."
  },
  "BDR-024": {
   "display_name": "Mini Punjab",
   "street": "33rd Road",
   "street_id": "33rd-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "butter chicken",
   "caption": "Butter chicken, extra butter, koi sharam nahi."
  },
  "BDR-032": {
   "display_name": "Shankar Vada Pav",
   "street": "Guru Nanak Road",
   "street_id": "guru-nanak-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "cart_area",
   "coord_confidence": null,
   "dish": "vada pav",
   "caption": "Cart se dukaan tak, recipe wahi."
  },
  "BDR-033": {
   "display_name": "Jai Jawan",
   "street": "Linking Road",
   "street_id": "linking-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "linking-road",
   "pin_type": "cart_area",
   "coord_confidence": null,
   "dish": "fish fry",
   "caption": "Fish fry. Do plate pe, tel haath pe."
  },
  "BDR-034": {
   "display_name": "Jai Mahavir Sandwich Stall",
   "street": "Linking Road",
   "street_id": "linking-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "linking-road",
   "pin_type": "cart_area",
   "coord_confidence": null,
   "dish": "grilled sandwich",
   "caption": "Stall chhota, sandwich mota."
  },
  "BDR-035": {
   "display_name": "Gupta Bhelpuri Centre",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "cart_area",
   "coord_confidence": null,
   "dish": "bhel puri",
   "caption": "Bhel puri, sev puri, ek paper plate."
  },
  "BDR-037": {
   "display_name": "Swagat Tea Junction",
   "street": "Bandra Station Road",
   "street_id": "bandra-station-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "cart_area",
   "coord_confidence": null,
   "dish": "cutting chai",
   "caption": "Chai station pe, khade khade, teen ghoont."
  },
  "BDR-038": {
   "display_name": "New Riyaz Restaurant",
   "street": "Bandra Station Road",
   "street_id": "bandra-station-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "mutton biryani",
   "caption": "Mutton biryani, station ke shor mein."
  },
  "BDR-039": {
   "display_name": "Cakecentre",
   "street": "Swami Vivekanand Road",
   "street_id": "swami-vivekanand-road",
   "short_street": "SV Road",
   "set": "street",
   "stamp_street": "swami-vivekanand-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "pastries",
   "caption": ""
  },
  "BDR-040": {
   "display_name": "Sai Sagar",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "dosa",
   "caption": "Dosa ek page pe, pizza doosre pe. Sab veg."
  },
  "BDR-041": {
   "display_name": "Deepa Bar and Restaurant",
   "street": "Jarimari Road",
   "street_id": "jarimari-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "chicken masala",
   "caption": "Bar hai, par khana afterthought nahi."
  },
  "BDR-042": {
   "display_name": "Merwans Cake Shop",
   "street": "Gurunanak Marg",
   "street_id": "gurunanak-marg",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "mawa cake",
   "caption": "Mawa cake dibbe se, chai flask se."
  },
  "BDR-044": {
   "display_name": "Eros Sweets",
   "street": "Ramdas Naik Road",
   "street_id": "ramdas-naik-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "mithai",
   "caption": "Mithai tol ke, paper mein."
  },
  "BDR-045": {
   "display_name": "East 7th Pizza and Deli",
   "street": "Chinchpokli Road",
   "street_id": "chinchpokli-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "pizza",
   "caption": "Pizza patla, accent mota."
  },
  "BDR-046": {
   "display_name": "Gokul Refreshments",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "cart_area",
   "coord_confidence": null,
   "dish": "tava pulao",
   "caption": "Tava pulao. Subah kharab thi, ab theek."
  },
  "BDR-047": {
   "display_name": "Tossin Pizza",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "pizza",
   "caption": "Pizza order pe toss hota hai."
  },
  "BDR-048": {
   "display_name": "Yoko Sizzlers",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "chicken sizzler",
   "caption": "Plate aati hai, awaaz pehle."
  },
  "BDR-049": {
   "display_name": "Joshh - Indian Street Eats",
   "street": "Gurunanak Marg",
   "street_id": "gurunanak-marg",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "pav bhaji",
   "caption": "Pav bhaji, volume full."
  },
  "BDR-050": {
   "display_name": "Shakey Wakey",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "thick shake",
   "caption": "Shake itni thick, chammach khada reh jaye."
  },
  "BDR-053": {
   "display_name": "K-Bites",
   "street": "Boran Road",
   "street_id": "boran-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "Korean fried chicken",
   "caption": "Korean fried chicken. Ungliyan chipki rahengi."
  },
  "BDR-054": {
   "display_name": "The Dravidian",
   "street": "Boran Road",
   "street_id": "boran-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "ghee podi dosa",
   "caption": "Ghee podi dosa. Mirchi se maafi nahi."
  },
  "BDR-055": {
   "display_name": "Dessertaria",
   "street": "Linking Road",
   "street_id": "linking-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "linking-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "gelato",
   "caption": "Gelato cup mein, cone mein, ya raat do baje pachhtawa."
  },
  "BDR-057": {
   "display_name": "DP's Spice",
   "street": "Road No 8",
   "street_id": "road-no-8",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "chilli chicken",
   "caption": "Chinese, Bandra accent, extra schezwan."
  },
  "BDR-058": {
   "display_name": "CakePiper",
   "street": "Road No 8",
   "street_id": "road-no-8",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "cakes",
   "caption": "Cake order pe pipe hota hai."
  },
  "BDR-059": {
   "display_name": "Sanjay Vada Pav",
   "street": "Kherwadi Road",
   "street_id": "kherwadi-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "cart_area",
   "coord_confidence": null,
   "dish": "vada pav",
   "caption": "Vada pav, auto ke modne se pehle."
  },
  "BDR-061": {
   "display_name": "Raja ( Southindian FAST FOOD )",
   "street": "Kherwadi Road",
   "street_id": "kherwadi-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "dosa",
   "caption": "Train wale ke liye dosa, do minute mein."
  },
  "BDR-063": {
   "display_name": "Kuuraku",
   "street": "Swami Vivekanand Road",
   "street_id": "swami-vivekanand-road",
   "short_street": "SV Road",
   "set": "street",
   "stamp_street": "swami-vivekanand-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "yakitori",
   "caption": "Yakitori, office ke baad."
  },
  "BDR-064": {
   "display_name": "Seasee",
   "street": "Swami Vivekanand Road",
   "street_id": "swami-vivekanand-road",
   "short_street": "SV Road",
   "set": "street",
   "stamp_street": "swami-vivekanand-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "ramen",
   "caption": "Ramen, sushi, chopsticks maangne pe."
  },
  "BDR-067": {
   "display_name": "Guru Kripa Pani Puri",
   "street": "Linking Road",
   "street_id": "linking-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "linking-road",
   "pin_type": "cart_area",
   "coord_confidence": null,
   "dish": "pani puri",
   "caption": "Chhe ek saath, baat nahi."
  },
  "BDR-068": {
   "display_name": "Copper Chimney",
   "street": "Linking Road",
   "street_id": "linking-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "linking-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "butter chicken",
   "caption": "Kabab pehle, butter chicken baad mein."
  },
  "BDR-069": {
   "display_name": "Habibis",
   "street": "Swami Vivekanand Road",
   "street_id": "swami-vivekanand-road",
   "short_street": "SV Road",
   "set": "street",
   "stamp_street": "swami-vivekanand-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "biryani",
   "caption": "Biryani aur roll. Dono le lo."
  },
  "BDR-070": {
   "display_name": "Earth Cafe",
   "street": "Waterfield Road",
   "street_id": "waterfield-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "waterfield-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "cold pressed juice",
   "caption": "Salad kha lo. Kal phir chilli chicken."
  },
  "BDR-071": {
   "display_name": "House of Koobideh",
   "street": "Swami Vivekanand Road",
   "street_id": "swami-vivekanand-road",
   "short_street": "SV Road",
   "set": "street",
   "stamp_street": "swami-vivekanand-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "koobideh kebab",
   "caption": "Kabab chawal ke upar, kesar ke saath."
  },
  "BDR-073": {
   "display_name": "D'Costa Bakery",
   "street": "Bazar Road",
   "street_id": "bazar-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "bazar-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "bread",
   "caption": "Bread paper mein, garam."
  },
  "BDR-074": {
   "display_name": "Stomach",
   "street": "RK Patkar Marg (Waterfield Road)",
   "street_id": "rk-patkar-marg-waterfield-road",
   "short_street": "Waterfield Road",
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "chicken Manchurian dry",
   "caption": "Naam padh ke mat jaao. Manchurian mangao."
  },
  "BDR-075": {
   "display_name": "Maaji's Foods",
   "street": "General Arun Kumar Vaidya Marg",
   "street_id": "general-arun-kumar-vaidya-marg",
   "short_street": "Vaidya Marg",
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "chicken 65",
   "caption": "Chicken 65, curry patta zyada."
  },
  "BDR-077": {
   "display_name": "Arbab",
   "street": "28th Road",
   "street_id": "28th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "shawarma",
   "caption": "Shawarma, garlic sauce, aur ek extra tissue."
  },
  "BDR-078": {
   "display_name": "Donna Deli",
   "street": "Swami Vivekanand Road",
   "street_id": "swami-vivekanand-road",
   "short_street": "SV Road",
   "set": "street",
   "stamp_street": "swami-vivekanand-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "deli sandwich",
   "caption": "Din mein deli, raat mein Asian."
  },
  "BDR-079": {
   "display_name": "Hakkasan",
   "street": "Waterfield Road",
   "street_id": "waterfield-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "waterfield-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "dim sum",
   "caption": ""
  },
  "BDR-080": {
   "display_name": "National Bakery",
   "street": "Bazar Road",
   "street_id": "bazar-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "bazar-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "bread",
   "caption": ""
  },
  "BDR-082": {
   "display_name": "La' Braco",
   "street": "St Peter's Road",
   "street_id": "st-peter-s-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "pastries",
   "caption": "Pastry chhoti, dibba neat."
  },
  "BDR-083": {
   "display_name": "Tandy's Creamery",
   "street": "Bazar Road",
   "street_id": "bazar-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "bazar-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "ice cream",
   "caption": "Cone le lo, ghar tak chalte hue kha lo."
  },
  "BDR-084": {
   "display_name": "Bandra Eats",
   "street": "Bazar Road",
   "street_id": "bazar-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "bazar-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "sandwiches",
   "caption": "Sandwich aur roll, jaldi wale ke liye."
  },
  "BDR-085": {
   "display_name": "Balaji Restaurant",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "dosa",
   "caption": "Chaar cuisine, ek menu, koi confusion nahi."
  },
  "BDR-086": {
   "display_name": "Bawa Zest by Cheron",
   "street": "Hill Road",
   "street_id": "hill-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "hill-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "cakes",
   "caption": "Cake, Parsi accent ke saath."
  },
  "BDR-087": {
   "display_name": "Jimme's Kitchen",
   "street": "St Peter Road",
   "street_id": "st-peter-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "chilli chicken",
   "caption": "Chinese, garlic zyada, baaki theek."
  },
  "BDR-094": {
   "display_name": "Persian Darbar",
   "street": "Linking Road",
   "street_id": "linking-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "linking-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "biryani",
   "caption": "Biryani, aur kabab raaste ke liye."
  },
  "BDR-098": {
   "display_name": "Bademiya",
   "street": "Linking Road",
   "street_id": "linking-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "linking-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "seekh kebab",
   "caption": "Colaba ka cousin, wahi dhuan."
  },
  "BDR-103": {
   "display_name": "Tavaa Restaurant",
   "street": "24th Road",
   "street_id": "24th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "24th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "tawa chicken",
   "caption": "Tawa se seedha plate pe."
  },
  "BDR-107": {
   "display_name": "1441 Pizzeria",
   "street": "30th Road",
   "street_id": "30th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "30th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "pizza",
   "caption": ""
  },
  "BDR-108": {
   "display_name": "Bora Bora",
   "street": "30th Road",
   "street_id": "30th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "30th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "bar bites",
   "caption": "Lagoon ke naam pe bar. Lagoon kahin nahi."
  },
  "BDR-109": {
   "display_name": "GOH JIA TING",
   "street": "RK Patkar Marg",
   "street_id": "rk-patkar-marg",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "chilli crab",
   "caption": "Chilli crab, traffic ke ek floor upar."
  },
  "BDR-110": {
   "display_name": "Bru Baabaa",
   "street": "29th Road",
   "street_id": "29th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "29th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "shawarma",
   "caption": "Shawarma aur cold coffee, ek hi stop."
  },
  "BDR-112": {
   "display_name": "Sigdi",
   "street": "29th Road",
   "street_id": "29th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "29th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "tandoori chicken",
   "caption": "Tandoori, aur baal mein dhuan."
  },
  "BDR-113": {
   "display_name": "Masa Bakery Bandra",
   "street": "36th Road",
   "street_id": "36th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "bread",
   "caption": "Bread garam. Ghar pahunchne se pehle khatam."
  },
  "BDR-115": {
   "display_name": "Zima",
   "street": "36th Road",
   "street_id": "36th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "chicken shawarma",
   "caption": "Shawarma tight lipta, chalte chalte khatam."
  },
  "BDR-119": {
   "display_name": "Bombay Coffee House",
   "street": "Waterfield Road",
   "street_id": "waterfield-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "waterfield-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "filter coffee",
   "caption": "Do table, ek coffee, laptop band."
  },
  "BDR-120": {
   "display_name": "Bombay Taco Company",
   "street": "28th Road",
   "street_id": "28th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "tacos",
   "caption": "Taco desi style. Cheese kaam kar raha hai."
  },
  "BDR-125": {
   "display_name": "Doner Shack",
   "street": "Waterfield Road",
   "street_id": "waterfield-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "waterfield-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "doner kebab",
   "caption": "Paper wrap, cutlery nahi."
  },
  "BDR-127": {
   "display_name": "Eat Around the Corner",
   "street": "24th Road",
   "street_id": "24th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "24th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "burger",
   "caption": "Burger, loaded fries, ghar jaate hue."
  },
  "BDR-134": {
   "display_name": "Poetry by Love and Cheesecake",
   "street": "24th Road",
   "street_id": "24th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "24th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "cheesecake",
   "caption": "Cheesecake, aur side mein shayari. Shayari optional."
  },
  "BDR-152": {
   "display_name": "Uncommonn",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "sandwich",
   "caption": ""
  },
  "BDR-163": {
   "display_name": "The Coconut Boy",
   "street": "29th Road",
   "street_id": "29th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "29th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "Goan fish curry",
   "caption": "Goan curry, nariyal full."
  },
  "BDR-166": {
   "display_name": "The Family Table By Joseph's",
   "street": "29th Road",
   "street_id": "29th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "29th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "sandwich",
   "caption": "Joseph's family ka sandwich, khade khade."
  },
  "BDR-169": {
   "display_name": "Cafe Bandra",
   "street": "30th Road",
   "street_id": "30th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "30th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "paneer tikka masala",
   "caption": ""
  },
  "BDR-172": {
   "display_name": "Joseph's Tandoori Chicken",
   "street": "29th Road",
   "street_id": "29th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "29th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "tandoori chicken",
   "caption": ""
  },
  "BDR-175": {
   "display_name": "Miya Kebabs",
   "street": "30th Road",
   "street_id": "30th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "30th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "seekh kebab",
   "caption": "Seekh, dhuan, aur raat."
  },
  "BDR-179": {
   "display_name": "Caf\u00e9 Mommy Joon",
   "street": "24th Road",
   "street_id": "24th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "24th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "chelo kebab",
   "caption": "Chelo kebab, neeche kesar chawal."
  },
  "BDR-180": {
   "display_name": "Le15 Patisserie",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "macarons",
   "caption": "Macaron ek ek karke chuno. Jaldi mat karo."
  },
  "BDR-182": {
   "display_name": "Benne Heritage Bangalore Dosa",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "benne dosa",
   "caption": "Ghee pehle, dosa baad mein."
  },
  "BDR-185": {
   "display_name": "Cafe Frozen Fun",
   "street": "30th Road",
   "street_id": "30th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "30th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "ice cream",
   "caption": ""
  },
  "BDR-186": {
   "display_name": "Shree Sagar Veg Restaurant",
   "street": "30th Road",
   "street_id": "30th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "30th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "dosa",
   "caption": ""
  },
  "BDR-198": {
   "display_name": "The Bar Stock Exchange",
   "street": "33rd Road",
   "street_id": "33rd-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "bar food",
   "caption": "Cocktail ka daam board pe, bheed ke hisaab se."
  },
  "BDR-208": {
   "display_name": "Bonobo",
   "street": "33rd Road",
   "street_id": "33rd-road",
   "short_street": null,
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "bar food",
   "caption": "Do drink ke baad naam bhool jaoge."
  },
  "BDR-225": {
   "display_name": "Scarlett House",
   "street": "Dr. BR Ambedkar Road",
   "street_id": "dr-br-ambedkar-road",
   "short_street": "Ambedkar Road",
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "modern Indian plates",
   "caption": ""
  },
  "BDR-235": {
   "display_name": "Vietnom Mumbai",
   "street": "23rd Road (St. Theresa's Road)",
   "street_id": "23rd-road-st-theresa-s-road",
   "short_street": "23rd Road",
   "set": "street",
   "stamp_street": null,
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "pho",
   "caption": "Pho aur banh mi, herbs mutthi bhar."
  },
  "BDR-239": {
   "display_name": "Pomodoro",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "pasta",
   "caption": "Pasta, aur tomato apna kaam karta hai."
  },
  "BDR-242": {
   "display_name": "Tamari",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "dim sum",
   "caption": "Dim sum aur sushi, chopsticks table ke liye."
  },
  "BDR-258": {
   "display_name": "Bombay Brioche",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "brioche",
   "caption": "Brioche aur coffee, chalte hue kha lo."
  },
  "BDR-260": {
   "display_name": "Chocolateria San Churro",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "churros",
   "caption": "Churro order pe, cheeni sab pe."
  },
  "BDR-261": {
   "display_name": "Kunafa World",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "kunafa",
   "caption": "Kunafa dibbe mein, syrup har kone mein."
  },
  "BDR-267": {
   "display_name": "Sixteen 33",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "bar food",
   "caption": "Bar, apne address ke naam pe."
  },
  "BDR-270": {
   "display_name": "Haji Ali Juice Centre",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "short_street": "16th Road",
   "set": "street",
   "stamp_street": "padmashree-mohammed-rafi-marg-16th-road",
   "pin_type": "point",
   "coord_confidence": null,
   "dish": "falooda",
   "caption": "Falooda, bina causeway ke."
  }
 },
 "share": {
  "street_card": {
   "size": [
    1080,
    1350
   ],
   "fields": [
    {
     "name": "street",
     "from": "streets[].street"
    },
    {
     "name": "found",
     "from": "count of stamped card_ids for that street"
    },
    {
     "name": "total",
     "from": "streets[].card_count"
    },
    {
     "name": "pin_map",
     "from": "cards[].street_id + visited flag, lit or dark"
    },
    {
     "name": "url",
     "from": "game url with ?from=<player ref>"
    }
   ],
   "banned": [
    "percentage of all cards",
    "rank",
    "streak",
    "any claim about the food"
   ]
  },
  "dish_card": {
   "size": [
    1080,
    1350
   ],
   "fields": [
    {
     "name": "dish",
     "from": "cards[].dish"
    },
    {
     "name": "place",
     "from": "cards[].display_name"
    },
    {
     "name": "street",
     "from": "cards[].street"
    },
    {
     "name": "line",
     "from": "layer tagline, unedited"
    },
    {
     "name": "mark",
     "from": "hidden_eight[].mark when the card is a hunt"
    },
    {
     "name": "url",
     "from": "game url with ?from=<player ref>"
    }
   ],
   "banned": [
    "rating",
    "price",
    "any claim about the food"
   ]
  },
  "hidden_eight": {
   "size": [
    1080,
    1350
   ],
   "fields": [
    {
     "name": "found",
     "from": "count of hidden_eight ids stamped"
    },
    {
     "name": "total",
     "from": "len(hidden_eight) == 8"
    },
    {
     "name": "marks",
     "from": "names of the found ones, or silhouettes"
    },
    {
     "name": "url",
     "from": "game url with ?from=<player ref>"
    }
   ],
   "banned": [
    "list of the unfound ones",
    "hint text"
   ]
  }
 },
 "not_collectable": {
  "background_count": 92,
  "note": "texture, hunt noise, landmarks; never a card"
 },
 "outside_tile": {
  "rows": 80,
  "cards": [
   {
    "id": "BDR-003",
    "name": "Highway Gomantak"
   },
   {
    "id": "BDR-013",
    "name": "Bombay Daak"
   },
   {
    "id": "BDR-014",
    "name": "Mokai"
   },
   {
    "id": "BDR-016",
    "name": "Sweet Bengal"
   },
   {
    "id": "BDR-021",
    "name": "Bandra Born"
   },
   {
    "id": "BDR-026",
    "name": "Brooke Bond Taj Mahal Tea House"
   },
   {
    "id": "BDR-030",
    "name": "The Bagel Shop"
   },
   {
    "id": "BDR-031",
    "name": "Gaijin"
   },
   {
    "id": "BDR-036",
    "name": "Yummies"
   },
   {
    "id": "BDR-043",
    "name": "Amber"
   },
   {
    "id": "BDR-056",
    "name": "Pareva Vada Pav & Refreshment"
   },
   {
    "id": "BDR-062",
    "name": "Mani's Cafe"
   },
   {
    "id": "BDR-066",
    "name": "Amey"
   },
   {
    "id": "BDR-072",
    "name": "Belvedere"
   },
   {
    "id": "BDR-076",
    "name": "Cafe Terrace at Night"
   },
   {
    "id": "BDR-081",
    "name": "Ice and Spice"
   }
  ],
  "hunts": [
   {
    "id": "BDR-010",
    "name": "Tanjore Tiffin Room"
   },
   {
    "id": "BDR-029",
    "name": "Torii"
   }
  ]
 }
};
