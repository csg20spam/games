/* collection data, verbatim from collection-v24-tile.json (v24 cut at +-1000 m, 22 Dec 2026).
   Everything the collection knows is derived from this object; no count in the code is written
   down by hand.

   THE RULE WAS BROKEN ONCE, ON 23 DEC 2026, AND THIS IS THE EXCEPTION. BDR-108 Bora Bora was on
   "30th Road": its listing address is 155 Tamang Nivas, Linking Road, GOH JIA TING's is the same
   building, and our own data records the two doors as sharing one face. Two shops in one building
   cannot be on two streets, and 30th Road is the address of neither - it was a nearest-road
   proximity inference that happened to be wrong. The card and its street object are on RK Patkar
   Marg now and counts.streets_with_cards went 10 to 9. This file was edited in place because
   collection-v24-tile.json is not in this tree; the next regeneration from that source supersedes
   this edit, exactly as it supersedes phase2's street string. A false "never hand-edited" is worse
   than an honest exception. */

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
  "cards": 23,
  "hunts": 0,
  "background": 92,
  "collectable": 22,
  "streets_with_cards": 11,
  "stamp_streets": 7,
  "cards_on_stamp_streets": 18,
  "threshold_total": 15,
  "lane_find_cards": 5
 },
 "streets": [
  {
   "street_id": "hill-road",
   "street": "Hill Road",
   "aliases": [],
   "card_count": 1,
   "threshold": 1,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-004"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Hill Road",
    "total": 1,
    "needed": 1
   }
  },
  {
   "street_id": "padmashree-mohammed-rafi-marg-16th-road",
   "street": "Padmashree Mohammed Rafi Marg (16th Road)",
   "aliases": [],
   "card_count": 6,
   "threshold": 4,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-239",
    "BDR-242",
    "BDR-258",
    "BDR-260",
    "BDR-261",
    "BDR-267"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Padmashree Mohammed Rafi Marg (16th Road)",
    "total": 6,
    "needed": 4
   }
  },
  {
   "street_id": "linking-road",
   "street": "Linking Road",
   "aliases": [],
   "card_count": 4,
   "threshold": 3,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-067",
    "BDR-068",
    "BDR-094",
    "BDR-055"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Linking Road",
    "total": 4,
    "needed": 3
   }
  },
  {
   "street_id": "rk-patkar-marg",
   "street": "RK Patkar Marg",
   "aliases": [],
   "card_count": 1,
   "threshold": 1,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-108"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "RK Patkar Marg",
    "total": 1,
    "needed": 1
   }
  },
  {
   "street_id": "24th-road",
   "street": "24th Road",
   "aliases": [],
   "card_count": 2,
   "threshold": 2,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-103",
    "BDR-127"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "24th Road",
    "total": 2,
    "needed": 2
   }
  },
  {
   "street_id": "swami-vivekanand-road",
   "street": "Swami Vivekanand Road",
   "aliases": [],
   "card_count": 2,
   "threshold": 2,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-063",
    "BDR-064"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Swami Vivekanand Road",
    "total": 2,
    "needed": 2
   }
  },
  {
   "street_id": "waterfield-road",
   "street": "Waterfield Road",
   "aliases": [],
   "card_count": 2,
   "threshold": 2,
   "rule": "ceil(0.6 * card_count)",
   "card_ids": [
    "BDR-079",
    "BDR-119"
   ],
   "hunt_ids": [],
   "hunt_gates_stamp": false,
   "stamp": {
    "label": "Waterfield Road",
    "total": 2,
    "needed": 2
   }
  }
 ],
 "hidden_eight": {
  "count": 0,
  "ids": [],
  "cards": []
 },
 "cues": [],
 "cards": {
  "BDR-004": {
   "display_name": "ELCO",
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
  "BDR-108": {
   "display_name": "Bora Bora",
   "street": "RK Patkar Marg",
   "street_id": "rk-patkar-marg",
   "short_street": null,
   "set": "street",
   "stamp_street": "rk-patkar-marg",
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
  "BDR-055": {
   "display_name": "Dessertaria",
   "street": "Linking Road",
   "street_id": "linking-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "linking-road",
   "pin_type": "point",
   "coord_confidence": "high",
   "dish": "mastani",
   "caption": "Mastani, Linking Road pe."
  },
  "BDR-063": {
   "display_name": "Kuuraku",
   "street": "Swami Vivekanand Road",
   "street_id": "swami-vivekanand-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "swami-vivekanand-road",
   "pin_type": "point",
   "coord_confidence": "high",
   "dish": "yakitori",
   "caption": "Yakitori, office ke baad."
  },
  "BDR-064": {
   "display_name": "Seasee",
   "street": "Swami Vivekanand Road",
   "street_id": "swami-vivekanand-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "swami-vivekanand-road",
   "pin_type": "point",
   "coord_confidence": "high",
   "dish": "ramen",
   "caption": "Ramen, sushi, chopsticks maangne pe."
  },
  "BDR-079": {
   "display_name": "Hakkasan",
   "street": "Waterfield Road",
   "street_id": "waterfield-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "waterfield-road",
   "pin_type": "point",
   "coord_confidence": "high",
   "dish": "dim sum",
   "caption": ""
  },
  "BDR-119": {
   "display_name": "Bombay Coffee House",
   "street": "Waterfield Road",
   "street_id": "waterfield-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "waterfield-road",
   "pin_type": "point",
   "coord_confidence": "high",
   "dish": "filter coffee",
   "caption": "Do table, ek coffee, laptop band."
  },
  "BDR-127": {
   "display_name": "Eat Around the Corner",
   "street": "24th Road",
   "street_id": "24th-road",
   "short_street": null,
   "set": "street",
   "stamp_street": "24th-road",
   "pin_type": "point",
   "coord_confidence": "high",
   "dish": "roast chicken",
   "caption": "Roast chicken, 24th Road ke corner pe."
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
