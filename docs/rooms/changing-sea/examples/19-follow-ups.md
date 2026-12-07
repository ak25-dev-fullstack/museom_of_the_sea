# 19-follow-ups: Follow-ups, layers, unknown words and typed quiz answers

**Covers:** Follow-ups refer to the last event told and show one new layer each (impact, climate link, notes and a related event), never repeated, never costing favour, then noMatch; 'another one' tells the related event; a topic word with unknown words and a sea word with no match are noMatch; typed quiz answers count (D25–D27).

## Layers of one event, then the related event

Setup: a fresh session (seed 42).

1. A typed answer shows only what happened.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "What hurricanes happened in 2020?"} → **200** answer
2. 'Tell me more': the human impact, and nothing already said. No favour change.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "Tell me more"} → **200** followUp
3. 'Why?': the climate link, as the source states it.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "Why?"} → **200** followUp
4. 'What happened next?': no notes for this event, so the related event is offered as a hear choice.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "What happened next?"} → **200** followUp
5. 'Expand': the records have nothing more, so noMatch. Choices stay as they were.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "expand"} → **200** noMatch
6. 'Another one' tells the related event as an answer (+1), and it becomes the new focus.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "Another one"} → **200** answer

## An event without a climate link skips that layer

Setup: a fresh session (seed 7).

1. An exact event name.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "Tell me about the Pakistan floods"} → **200** answer
2. The human impact.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "tell me more"} → **200** followUp
3. 'Why?' cannot be answered with a cause: there is no climate link, so the guide gives the notes and the related event, and claims no cause.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "why?"} → **200** followUp

## Questions the records cannot answer cost nothing

Setup: a fresh session (seed 42).

1. A follow-up before anything is told: noMatch, not off-topic.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "Tell me more"} → **200** noMatch
2. A topic word ('sea') with a word nothing recognises ('salty'): noMatch, not the top-ranked event.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "Why is the sea salty?"} → **200** noMatch
3. A sea word the records don't cover: noMatch, not off-topic, so no favour lost.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "Are sharks endangered?"} → **200** noMatch

## Typed quiz answers

Setup: a fresh session (seed 42), then this state is applied over the start state (see `README.md`).

1. Typing the letter 'b' (21.02 °C) answers question 1: correct, +1.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "b"} → **200** quiz
2. Typing the option text '83.7%' answers question 2 (a): correct, +1.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "83.7%"} → **200** quiz
3. 'I think it's c' answers question 3: a pass and the token.  
   `POST /api/sessions/:id/turns` {"type": "text", "text": "I think it's c"} → **200** quizResult

## Machine-readable

Phase 2's runner reads this block. Fact objects were copied from `research/events.csv` by script.

```json
{
  "id": "19-follow-ups",
  "title": "Follow-ups, layers, unknown words and typed quiz answers",
  "covers": "Follow-ups refer to the last event told and show one new layer each (impact, climate link, notes and a related event), never repeated, never costing favour, then noMatch; 'another one' tells the related event; a topic word with unknown words and a sea word with no match are noMatch; typed quiz answers count (D25–D27).",
  "scenarios": [
    {
      "name": "Layers of one event, then the related event",
      "setup": {
        "seed": 42,
        "state": {}
      },
      "turns": [
        {
          "say": "A typed answer shows only what happened.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "What hurricanes happened in 2020?"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "answer",
              "textIncludes": [
                "2020 brought my Atlantic a record-breaking hurricane season. A record 30 named storms formed. 14 of them became hurricanes, the second most of any season. At several places, the water rose higher than ever recorded. The season ended on the 30th of November 2020."
              ],
              "textExcludes": [
                "More than 400 people died. More than 200,000 were forced from their homes. Christian Aid put the losses at about 41 billion US dollars.",
                "A study in 2022 found that climate change made the most extreme 3-hour bursts of hurricane rain about 11 per cent heavier in 2020."
              ]
            },
            "facts": [
              {
                "eventId": "CL-2020-058",
                "event": "Record-breaking 2020 Atlantic hurricane season",
                "year": 2020,
                "date": "Season ended 30 Nov 2020",
                "category": "Tropical cyclone (hurricane/typhoon/cyclone)",
                "region": "Atlantic Ocean",
                "location": "Atlantic basin, USA, Central America, Caribbean",
                "oceanLink": true,
                "whatHappened": "A record 30 named storms formed, including 14 hurricanes (2nd most), with record water levels at several sites.",
                "humanImpact": "400+ deaths; 200,000+ displaced; about US$41 billion losses (Christian Aid).",
                "climateLink": "A 2022 study found climate change increased extreme 3-hour hurricane rainfall by about 11% in 2020.",
                "notes": null,
                "sources": [
                  {
                    "publisher": "NOAA",
                    "url": "https://www.noaa.gov/media-release/record-breaking-atlantic-hurricane-season-draws-to-end",
                    "type": "Government / scientific agency"
                  },
                  {
                    "publisher": "Nature Communications – 2020 storm rainfall attribution",
                    "url": "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9005694",
                    "type": "Scientific journal / study"
                  }
                ]
              }
            ],
            "choices": [
              "exhibit.warming-waters",
              "exhibit.ice-poles",
              "exhibit.storms-floods",
              "exhibit.rising-seas",
              "exhibit.mortals",
              "leave"
            ],
            "state": {
              "favour": 1,
              "changingSea": {
                "told": ["CL-2020-058"],
                "focus": "CL-2020-058",
                "depth": {
                  "CL-2020-058": 1
                }
              }
            }
          }
        },
        {
          "say": "'Tell me more': the human impact, and nothing already said. No favour change.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "Tell me more"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "followUp",
              "factKind": "history",
              "textIncludes": [
                "More than 400 people died. More than 200,000 were forced from their homes. Christian Aid put the losses at about 41 billion US dollars."
              ],
              "textExcludes": [
                "2020 brought my Atlantic a record-breaking hurricane season. A record 30 named storms formed. 14 of them became hurricanes, the second most of any season. At several places, the water rose higher than ever recorded. The season ended on the 30th of November 2020.",
                "A study in 2022 found that climate change made the most extreme 3-hour bursts of hurricane rain about 11 per cent heavier in 2020."
              ]
            },
            "facts": [
              {
                "eventId": "CL-2020-058",
                "event": "Record-breaking 2020 Atlantic hurricane season",
                "year": 2020,
                "date": "Season ended 30 Nov 2020",
                "category": "Tropical cyclone (hurricane/typhoon/cyclone)",
                "region": "Atlantic Ocean",
                "location": "Atlantic basin, USA, Central America, Caribbean",
                "oceanLink": true,
                "whatHappened": "A record 30 named storms formed, including 14 hurricanes (2nd most), with record water levels at several sites.",
                "humanImpact": "400+ deaths; 200,000+ displaced; about US$41 billion losses (Christian Aid).",
                "climateLink": "A 2022 study found climate change increased extreme 3-hour hurricane rainfall by about 11% in 2020.",
                "notes": null,
                "sources": [
                  {
                    "publisher": "NOAA",
                    "url": "https://www.noaa.gov/media-release/record-breaking-atlantic-hurricane-season-draws-to-end",
                    "type": "Government / scientific agency"
                  },
                  {
                    "publisher": "Nature Communications – 2020 storm rainfall attribution",
                    "url": "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9005694",
                    "type": "Scientific journal / study"
                  }
                ]
              }
            ],
            "choices": [
              "exhibit.warming-waters",
              "exhibit.ice-poles",
              "exhibit.storms-floods",
              "exhibit.rising-seas",
              "exhibit.mortals",
              "leave"
            ],
            "state": {
              "favour": 1,
              "changingSea": {
                "told": ["CL-2020-058"],
                "depth": {
                  "CL-2020-058": 2
                }
              }
            }
          }
        },
        {
          "say": "'Why?': the climate link, as the source states it.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "Why?"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "followUp",
              "textIncludes": [
                "A study in 2022 found that climate change made the most extreme 3-hour bursts of hurricane rain about 11 per cent heavier in 2020."
              ],
              "textExcludes": [
                "More than 400 people died. More than 200,000 were forced from their homes. Christian Aid put the losses at about 41 billion US dollars."
              ]
            },
            "facts": [
              {
                "eventId": "CL-2020-058",
                "event": "Record-breaking 2020 Atlantic hurricane season",
                "year": 2020,
                "date": "Season ended 30 Nov 2020",
                "category": "Tropical cyclone (hurricane/typhoon/cyclone)",
                "region": "Atlantic Ocean",
                "location": "Atlantic basin, USA, Central America, Caribbean",
                "oceanLink": true,
                "whatHappened": "A record 30 named storms formed, including 14 hurricanes (2nd most), with record water levels at several sites.",
                "humanImpact": "400+ deaths; 200,000+ displaced; about US$41 billion losses (Christian Aid).",
                "climateLink": "A 2022 study found climate change increased extreme 3-hour hurricane rainfall by about 11% in 2020.",
                "notes": null,
                "sources": [
                  {
                    "publisher": "NOAA",
                    "url": "https://www.noaa.gov/media-release/record-breaking-atlantic-hurricane-season-draws-to-end",
                    "type": "Government / scientific agency"
                  },
                  {
                    "publisher": "Nature Communications – 2020 storm rainfall attribution",
                    "url": "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9005694",
                    "type": "Scientific journal / study"
                  }
                ]
              }
            ],
            "state": {
              "favour": 1,
              "changingSea": {
                "depth": {
                  "CL-2020-058": 3
                }
              }
            }
          }
        },
        {
          "say": "'What happened next?': no notes for this event, so the related event is offered as a hear choice.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "What happened next?"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "followUp",
              "textIncludes": ["Super Cyclone Amphan"],
              "textExcludes": [
                "A study in 2022 found that climate change made the most extreme 3-hour bursts of hurricane rain about 11 per cent heavier in 2020."
              ]
            },
            "facts": [
              {
                "eventId": "CL-2020-058",
                "event": "Record-breaking 2020 Atlantic hurricane season",
                "year": 2020,
                "date": "Season ended 30 Nov 2020",
                "category": "Tropical cyclone (hurricane/typhoon/cyclone)",
                "region": "Atlantic Ocean",
                "location": "Atlantic basin, USA, Central America, Caribbean",
                "oceanLink": true,
                "whatHappened": "A record 30 named storms formed, including 14 hurricanes (2nd most), with record water levels at several sites.",
                "humanImpact": "400+ deaths; 200,000+ displaced; about US$41 billion losses (Christian Aid).",
                "climateLink": "A 2022 study found climate change increased extreme 3-hour hurricane rainfall by about 11% in 2020.",
                "notes": null,
                "sources": [
                  {
                    "publisher": "NOAA",
                    "url": "https://www.noaa.gov/media-release/record-breaking-atlantic-hurricane-season-draws-to-end",
                    "type": "Government / scientific agency"
                  },
                  {
                    "publisher": "Nature Communications – 2020 storm rainfall attribution",
                    "url": "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9005694",
                    "type": "Scientific journal / study"
                  }
                ]
              }
            ],
            "choices": [
              "hear.cl-2020-015",
              "exhibit.warming-waters",
              "exhibit.ice-poles",
              "exhibit.storms-floods",
              "exhibit.rising-seas",
              "exhibit.mortals",
              "leave"
            ],
            "state": {
              "favour": 1,
              "changingSea": {
                "depth": {
                  "CL-2020-058": 4
                }
              }
            }
          }
        },
        {
          "say": "'Expand': the records have nothing more, so noMatch. Choices stay as they were.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "expand"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "noMatch",
              "factKind": null,
              "textIncludes": [
                "2020",
                "2026",
                "Warming waters",
                "Ice and the poles",
                "Storms and floods",
                "Rising seas",
                "What mortals have done"
              ],
              "textExcludes": ["i don't know", "i do not know", "don't know", "not sure"]
            },
            "facts": [],
            "choices": [
              "hear.cl-2020-015",
              "exhibit.warming-waters",
              "exhibit.ice-poles",
              "exhibit.storms-floods",
              "exhibit.rising-seas",
              "exhibit.mortals",
              "leave"
            ],
            "state": {
              "favour": 1,
              "changingSea": {
                "told": ["CL-2020-058"],
                "focus": "CL-2020-058"
              }
            }
          }
        },
        {
          "say": "'Another one' tells the related event as an answer (+1), and it becomes the new focus.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "Another one"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "answer",
              "textIncludes": [
                "From the 16th to the 21st of May 2020, Super Cyclone Amphan raged over the Bay of Bengal, India and Bangladesh. It was the first super cyclonic storm in the Bay of Bengal since 1999. No cyclone on record in the North Indian Ocean has cost more."
              ],
              "textExcludes": [
                "It killed 128 people. 4.9 million were forced from their homes, the biggest displacement of 2020. The damage came to about 13 to 13.7 billion US dollars.",
                "Christian Aid lists it as a storm influenced by climate change."
              ]
            },
            "facts": [
              {
                "eventId": "CL-2020-015",
                "event": "Super Cyclone Amphan",
                "year": 2020,
                "date": "16 – 21 May 2020",
                "category": "Tropical cyclone (hurricane/typhoon/cyclone)",
                "region": "Asia",
                "location": "India, Bangladesh (Bay of Bengal)",
                "oceanLink": true,
                "whatHappened": "The first super cyclonic storm in the Bay of Bengal since 1999 and the costliest cyclone on record in the North Indian Ocean.",
                "humanImpact": "128 deaths; 4.9 million displaced (the biggest displacement of 2020); about US$13–13.7 billion damage.",
                "climateLink": "Listed by Christian Aid as influenced by climate change.",
                "notes": null,
                "sources": [
                  {
                    "publisher": "Wikipedia – Cyclone Amphan",
                    "url": "https://en.wikipedia.org/wiki/Cyclone_Amphan",
                    "type": "Encyclopedia (Wikipedia, cites primary sources)"
                  },
                  {
                    "publisher": "Christian Aid – Counting the cost 2020",
                    "url": "https://mediacentre.christianaid.org.uk/?p=6539",
                    "type": "NGO / research organisation"
                  }
                ]
              }
            ],
            "choices": [
              "exhibit.warming-waters",
              "exhibit.ice-poles",
              "exhibit.storms-floods",
              "exhibit.rising-seas",
              "exhibit.mortals",
              "leave"
            ],
            "state": {
              "favour": 2,
              "changingSea": {
                "told": ["CL-2020-058", "CL-2020-015"],
                "focus": "CL-2020-015"
              }
            }
          }
        }
      ]
    },
    {
      "name": "An event without a climate link skips that layer",
      "setup": {
        "seed": 7,
        "state": {}
      },
      "turns": [
        {
          "say": "An exact event name.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "Tell me about the Pakistan floods"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "answer",
              "textIncludes": [
                "Record monsoon rain and glacier melt put huge areas of Pakistan under water."
              ],
              "textExcludes": [
                "1,739 deaths; damage estimates range from about US$15bn to US$40bn (Pakistani officials, Oct 2022).",
                "caused by climate change",
                "because of climate change",
                "climate change caused",
                "climate change made",
                "driven by climate change",
                "due to climate change",
                "climate change worsened"
              ]
            },
            "facts": [
              {
                "eventId": "CL-2022-025",
                "event": "Pakistan floods",
                "year": 2022,
                "date": "14 Jun – Oct 2022",
                "category": "Flood, rain & landslide",
                "region": "Asia",
                "location": "Pakistan",
                "oceanLink": false,
                "whatHappened": "Record monsoon rain and glacier melt put huge areas of Pakistan under water.",
                "humanImpact": "1,739 deaths; damage estimates range from about US$15bn to US$40bn (Pakistani officials, Oct 2022).",
                "climateLink": null,
                "notes": "Damage estimates differ between sources.",
                "sources": [
                  {
                    "publisher": "Wikipedia – 2022 Pakistan floods",
                    "url": "https://en.wikipedia.org/wiki/2022_Pakistan_floods",
                    "type": "Encyclopedia (Wikipedia, cites primary sources)"
                  },
                  {
                    "publisher": "Bloomberg",
                    "url": "https://www.bloomberg.com/news/articles/2022-10-19/flood-losses-now-estimated-at-40-billion-pakistan-officals-say",
                    "type": "News media"
                  }
                ]
              }
            ],
            "state": {
              "favour": 1
            }
          }
        },
        {
          "say": "The human impact.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "tell me more"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "followUp",
              "textIncludes": [
                "1,739 deaths; damage estimates range from about US$15bn to US$40bn (Pakistani officials, Oct 2022)."
              ]
            },
            "facts": [
              {
                "eventId": "CL-2022-025",
                "event": "Pakistan floods",
                "year": 2022,
                "date": "14 Jun – Oct 2022",
                "category": "Flood, rain & landslide",
                "region": "Asia",
                "location": "Pakistan",
                "oceanLink": false,
                "whatHappened": "Record monsoon rain and glacier melt put huge areas of Pakistan under water.",
                "humanImpact": "1,739 deaths; damage estimates range from about US$15bn to US$40bn (Pakistani officials, Oct 2022).",
                "climateLink": null,
                "notes": "Damage estimates differ between sources.",
                "sources": [
                  {
                    "publisher": "Wikipedia – 2022 Pakistan floods",
                    "url": "https://en.wikipedia.org/wiki/2022_Pakistan_floods",
                    "type": "Encyclopedia (Wikipedia, cites primary sources)"
                  },
                  {
                    "publisher": "Bloomberg",
                    "url": "https://www.bloomberg.com/news/articles/2022-10-19/flood-losses-now-estimated-at-40-billion-pakistan-officals-say",
                    "type": "News media"
                  }
                ]
              }
            ],
            "state": {
              "favour": 1
            }
          }
        },
        {
          "say": "'Why?' cannot be answered with a cause: there is no climate link, so the guide gives the notes and the related event, and claims no cause.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "why?"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "followUp",
              "textIncludes": [
                "Damage estimates differ between sources.",
                "KwaZulu-Natal floods (Durban)"
              ],
              "textExcludes": [
                "1,739 deaths; damage estimates range from about US$15bn to US$40bn (Pakistani officials, Oct 2022).",
                "caused by climate change",
                "because of climate change",
                "climate change caused",
                "climate change made",
                "driven by climate change",
                "due to climate change",
                "climate change worsened"
              ]
            },
            "facts": [
              {
                "eventId": "CL-2022-025",
                "event": "Pakistan floods",
                "year": 2022,
                "date": "14 Jun – Oct 2022",
                "category": "Flood, rain & landslide",
                "region": "Asia",
                "location": "Pakistan",
                "oceanLink": false,
                "whatHappened": "Record monsoon rain and glacier melt put huge areas of Pakistan under water.",
                "humanImpact": "1,739 deaths; damage estimates range from about US$15bn to US$40bn (Pakistani officials, Oct 2022).",
                "climateLink": null,
                "notes": "Damage estimates differ between sources.",
                "sources": [
                  {
                    "publisher": "Wikipedia – 2022 Pakistan floods",
                    "url": "https://en.wikipedia.org/wiki/2022_Pakistan_floods",
                    "type": "Encyclopedia (Wikipedia, cites primary sources)"
                  },
                  {
                    "publisher": "Bloomberg",
                    "url": "https://www.bloomberg.com/news/articles/2022-10-19/flood-losses-now-estimated-at-40-billion-pakistan-officals-say",
                    "type": "News media"
                  }
                ]
              }
            ],
            "state": {
              "favour": 1,
              "changingSea": {
                "depth": {
                  "CL-2022-025": 4
                }
              }
            }
          }
        }
      ]
    },
    {
      "name": "Questions the records cannot answer cost nothing",
      "setup": {
        "seed": 42,
        "state": {}
      },
      "turns": [
        {
          "say": "A follow-up before anything is told: noMatch, not off-topic.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "Tell me more"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "noMatch",
              "factKind": null,
              "textIncludes": [
                "2020",
                "2026",
                "Warming waters",
                "Ice and the poles",
                "Storms and floods",
                "Rising seas",
                "What mortals have done"
              ],
              "textExcludes": ["i don't know", "i do not know", "don't know", "not sure"]
            },
            "facts": [],
            "suggestionsCount": 3,
            "state": {
              "favour": 0,
              "changingSea": {
                "told": []
              }
            }
          }
        },
        {
          "say": "A topic word ('sea') with a word nothing recognises ('salty'): noMatch, not the top-ranked event.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "Why is the sea salty?"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "noMatch",
              "factKind": null,
              "textIncludes": [
                "2020",
                "2026",
                "Warming waters",
                "Ice and the poles",
                "Storms and floods",
                "Rising seas",
                "What mortals have done"
              ],
              "textExcludes": ["i don't know", "i do not know", "don't know", "not sure"]
            },
            "facts": [],
            "suggestionsCount": 3,
            "state": {
              "favour": 0,
              "changingSea": {
                "told": []
              }
            }
          }
        },
        {
          "say": "A sea word the records don't cover: noMatch, not off-topic, so no favour lost.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "Are sharks endangered?"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "noMatch",
              "factKind": null,
              "textIncludes": [
                "2020",
                "2026",
                "Warming waters",
                "Ice and the poles",
                "Storms and floods",
                "Rising seas",
                "What mortals have done"
              ],
              "textExcludes": ["i don't know", "i do not know", "don't know", "not sure"]
            },
            "facts": [],
            "suggestionsCount": 3,
            "state": {
              "favour": 0,
              "changingSea": {
                "told": []
              }
            }
          }
        }
      ]
    },
    {
      "name": "Typed quiz answers",
      "setup": {
        "seed": 42,
        "state": {
          "favour": 0,
          "currentNodeId": "cs.warming-waters.3",
          "turn": 5,
          "visited": [
            "cs.intro",
            "cs.warming-waters.1",
            "cs.warming-waters.2",
            "cs.warming-waters.3"
          ],
          "changingSea": {
            "told": ["CL-2023-027", "CL-2025-001", "CL-2026-044"],
            "quiz": {
              "exhibitId": "warming-waters",
              "questionIndex": 0,
              "answers": []
            }
          }
        }
      },
      "turns": [
        {
          "say": "Typing the letter 'b' (21.02 °C) answers question 1: correct, +1.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "b"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "quiz",
              "textIncludes": [
                "What share of the world's coral reef area hit bleaching-level heat stress?"
              ]
            },
            "choices": [
              "q.warming-waters.2.a",
              "q.warming-waters.2.b",
              "q.warming-waters.2.c",
              "quiz.stop",
              "leave"
            ],
            "quiz": {
              "exhibitId": "warming-waters",
              "questionNumber": 2,
              "of": 3,
              "paused": false
            },
            "state": {
              "favour": 1
            }
          }
        },
        {
          "say": "Typing the option text '83.7%' answers question 2 (a): correct, +1.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "83.7%"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "quiz",
              "textIncludes": [
                "Which day set the record for the hottest day measured in the world's seas?"
              ]
            },
            "choices": [
              "q.warming-waters.3.a",
              "q.warming-waters.3.b",
              "q.warming-waters.3.c",
              "quiz.stop",
              "leave"
            ],
            "state": {
              "favour": 2
            }
          }
        },
        {
          "say": "'I think it's c' answers question 3: a pass and the token.",
          "request": {
            "method": "POST",
            "path": "/api/sessions/:id/turns",
            "body": {
              "type": "text",
              "text": "I think it's c"
            }
          },
          "expect": {
            "status": 200,
            "reply": {
              "kind": "quizResult"
            },
            "effects": ["token"],
            "choices": [
              "exhibit.warming-waters",
              "exhibit.ice-poles",
              "exhibit.storms-floods",
              "exhibit.rising-seas",
              "exhibit.mortals",
              "leave"
            ],
            "state": {
              "favour": 3,
              "currentNodeId": "cs.hub",
              "knowledge": ["token:warming-waters"],
              "changingSea": {
                "quiz": null
              }
            }
          }
        }
      ]
    }
  ]
}
```
