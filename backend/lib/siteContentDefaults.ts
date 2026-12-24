// GOV-02/14: the first wording of every public page. Edited wording is saved from Admin and shown in its place.
import type { ContentPage } from "./siteContent";

export const CONTENT_PAGES: ContentPage[] = [
  {
    "id": "about",
    "title": "About Us",
    "path": "/about",
    "group": "About the Anjuman",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "About Us",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Serving the Araian Community Since 1947"
      },
      {
        "key": "eyebrow",
        "label": "Small heading",
        "type": "text",
        "value": "Our Identity"
      },
      {
        "key": "heading",
        "label": "Main heading",
        "type": "text",
        "value": "Anjuman-e-Araian Pakistan"
      },
      {
        "key": "body",
        "label": "Introduction",
        "type": "long",
        "value": "Anjuman-e-Araian Pakistan is a registered community organization established in 1947, at the time of the founding of Pakistan. It was created to unite the Araian community — one of the largest and most historically significant communities of the Punjab — under a single platform for their collective welfare, development, and representation.\n\nThe Araian community has a proud agricultural heritage and has made immense contributions to Pakistan's social, political, and economic landscape. From farmers and soldiers to doctors, judges, and parliamentarians — the Araian community has distinguished itself in every field of national life.\n\nAnjuman-e-Araian today has a presence in all four provinces of Pakistan, Azad Kashmir, and among overseas Pakistanis. With over 120 district branches and hundreds of thousands of registered members, it remains one of the largest community organizations in the country.",
        "help": "Leave one empty line between paragraphs."
      },
      {
        "key": "image",
        "label": "Photo",
        "type": "image",
        "value": "https://images.unsplash.com/photo-1608020932658-d0e19a69580b?w=600&h=500&fit=crop&auto=format"
      },
      {
        "key": "badge_value",
        "label": "Figure on the photo",
        "type": "text",
        "value": "75+"
      },
      {
        "key": "badge_label",
        "label": "Words under that figure",
        "type": "text",
        "value": "Years of Service"
      },
      {
        "key": "pillars_heading",
        "label": "Pillars heading",
        "type": "text",
        "value": "Our Four Pillars"
      },
      {
        "key": "pillars",
        "label": "Pillars",
        "type": "items",
        "item": [
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "title": "Unity",
            "text": "Bringing together the Araian community across every province and district of Pakistan."
          },
          {
            "title": "Welfare",
            "text": "Providing healthcare, financial aid, and emergency assistance to members in need."
          },
          {
            "title": "Education",
            "text": "Scholarships, tuition support, and vocational training for deserving students."
          },
          {
            "title": "Representation",
            "text": "Advocating for the rights and interests of the Araian community at every level of governance."
          }
        ]
      },
      {
        "key": "stats",
        "label": "Figures",
        "type": "items",
        "item": [
          {
            "key": "value",
            "label": "Figure",
            "type": "text"
          },
          {
            "key": "label",
            "label": "Meaning",
            "type": "text"
          }
        ],
        "value": [
          {
            "value": "1947",
            "label": "Year Founded"
          },
          {
            "value": "500K+",
            "label": "Registered Members"
          },
          {
            "value": "120+",
            "label": "District Branches"
          },
          {
            "value": "25K+",
            "label": "Scholarships Awarded"
          }
        ],
        "help": "Check these figures against the Anjuman's own records."
      },
      {
        "key": "values_heading",
        "label": "Values heading",
        "type": "text",
        "value": "Our Core Values"
      },
      {
        "key": "values",
        "label": "Values",
        "type": "list",
        "value": [
          "Brotherhood and unity among all community members",
          "Transparency and accountability in organizational affairs",
          "Serving the poor and vulnerable without discrimination",
          "Promotion of education as the foundation of progress",
          "Preservation of cultural heritage and traditions",
          "Democratic governance and free and fair elections",
          "Respect for the law and the Constitution of Pakistan",
          "Inclusion of women and youth in all walks of community life"
        ]
      }
    ]
  },
  {
    "id": "vision-mission",
    "title": "Vision and Mission",
    "path": "/vision-mission",
    "group": "About the Anjuman",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Vision and Mission",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Our Purpose, Goals and Strategic Direction"
      },
      {
        "key": "vision_heading",
        "label": "Vision heading",
        "type": "text",
        "value": "Our Vision"
      },
      {
        "key": "vision",
        "label": "Vision",
        "type": "long",
        "value": "A prosperous, educated, united, and self-sufficient Araian community that plays a leading role in the social, economic, and political development of Pakistan.\n\nWe envision a future where every Araian family has access to quality education, healthcare, legal protection, and economic opportunity — and where the community's rich heritage is preserved and celebrated for generations to come.",
        "help": "Leave one empty line between paragraphs."
      },
      {
        "key": "mission_heading",
        "label": "Mission heading",
        "type": "text",
        "value": "Our Mission"
      },
      {
        "key": "mission",
        "label": "Mission",
        "type": "long",
        "value": "To unite, organize, and serve the Araian community across Pakistan and overseas through structured welfare programs, democratic governance, educational support, and cultural preservation.\n\nWe are committed to being the most credible, transparent, and effective community organization in Pakistan — one that its members can rely upon in times of need and celebrate in times of joy.",
        "help": "Leave one empty line between paragraphs."
      },
      {
        "key": "goals_heading",
        "label": "Goals heading",
        "type": "text",
        "value": "Strategic Goals"
      },
      {
        "key": "goals",
        "label": "Goals",
        "type": "items",
        "item": [
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "title": "Community Unity",
            "text": "Establish a functional branch in every tehsil of Pakistan and achieve 100% member registration by 2028."
          },
          {
            "title": "Educational Excellence",
            "text": "Double the scholarship fund, introduce merit-based awards, and launch a digital learning platform for community students."
          },
          {
            "title": "Health and Welfare",
            "text": "Set up permanent health desks in 50 districts, provide emergency relief funds, and partner with hospitals for discounted services."
          },
          {
            "title": "Women Empowerment",
            "text": "Establish an active women's wing in every province, provide vocational training, and ensure 30% women's representation in all committees."
          },
          {
            "title": "Youth Development",
            "text": "Launch a youth leadership program, create internship networks, and host annual youth conventions."
          },
          {
            "title": "Legal Aid",
            "text": "Create a community legal aid cell with volunteer lawyers in every provincial capital to assist members in legal matters."
          }
        ]
      },
      {
        "key": "principles_heading",
        "label": "Principles heading",
        "type": "text",
        "value": "Our Guiding Principles"
      },
      {
        "key": "principles",
        "label": "Principles",
        "type": "list",
        "value": [
          "Unity",
          "Service",
          "Integrity",
          "Education",
          "Justice",
          "Brotherhood",
          "Compassion",
          "Democracy",
          "Transparency",
          "Heritage"
        ]
      }
    ]
  },
  {
    "id": "history",
    "title": "History",
    "path": "/history",
    "group": "About the Anjuman",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "History",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Seven Decades of Service, Unity and Progress"
      },
      {
        "key": "intro",
        "label": "Introduction",
        "type": "long",
        "value": "The story of Anjuman-e-Araian is the story of a community's resilience, solidarity and determination to build a better future — from the turbulent days of Partition to the challenges of the 21st century."
      },
      {
        "key": "timeline",
        "label": "Timeline",
        "type": "items",
        "item": [
          {
            "key": "year",
            "label": "Year",
            "type": "text"
          },
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "year": "1947",
            "title": "Foundation",
            "text": "Anjuman-e-Araian is established in Lahore immediately after Pakistan's independence to unite the Araian community and address their immediate welfare needs in the new state."
          },
          {
            "year": "1952",
            "title": "First Convention",
            "text": "The first All-Pakistan Araian Convention is held in Lahore, attended by delegates from all four provinces. A formal constitution is adopted and the first Central Executive Committee elected."
          },
          {
            "year": "1960",
            "title": "Welfare Fund",
            "text": "A dedicated community welfare fund is established to provide financial assistance to poor families, widows, and orphans within the community."
          },
          {
            "year": "1971",
            "title": "Post-War Relief",
            "text": "The organization plays a key role in rehabilitating displaced Araian families following the 1971 war, setting up relief camps and coordinating aid distribution."
          },
          {
            "year": "1980",
            "title": "Scholarship Programme",
            "text": "The formal educational scholarship programme is launched, initially funding 50 students annually. This programme has since awarded over 25,000 scholarships."
          },
          {
            "year": "1990",
            "title": "Women's Wing",
            "text": "The Women's Wing of Anjuman-e-Araian is formally established, marking a commitment to gender-inclusive community development."
          },
          {
            "year": "1998",
            "title": "Legal Aid Cell",
            "text": "A Legal Aid Cell is launched in Lahore to provide free legal assistance to community members unable to afford legal representation."
          },
          {
            "year": "2005",
            "title": "Overseas Chapter",
            "text": "The first overseas chapter of Anjuman-e-Araian is established in the United Kingdom, followed by chapters in Saudi Arabia, UAE, and the USA."
          },
          {
            "year": "2010",
            "title": "Digital Expansion",
            "text": "The organization launches its first official website and digital membership system, connecting hundreds of thousands of members across the country."
          },
          {
            "year": "2018",
            "title": "National Recognition",
            "text": "Anjuman-e-Araian receives the National Community Service Award from the Government of Punjab in recognition of its decades of welfare and educational work."
          },
          {
            "year": "2022",
            "title": "Flood Relief",
            "text": "Following the devastating 2022 floods, the organization mobilizes over Rs. 50 million in relief goods, distributing aid to thousands of affected Araian families across Sindh and Punjab."
          },
          {
            "year": "2026",
            "title": "Today",
            "text": "With 120+ district branches, 500,000+ registered members, and active programs in education, health, legal aid, and overseas engagement, Anjuman-e-Araian continues to grow and serve."
          }
        ],
        "help": "Check each year and event against the Anjuman's own records."
      }
    ]
  },
  {
    "id": "constitution",
    "title": "Constitution and Memorandum",
    "path": "/constitution",
    "group": "About the Anjuman",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Constitution and Memorandum",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "The foundational document governing Anjuman-e-Araian Pakistan"
      },
      {
        "key": "documents",
        "label": "Document cards",
        "type": "items",
        "item": [
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          },
          {
            "key": "language",
            "label": "Language",
            "type": "text"
          }
        ],
        "value": [
          {
            "title": "Constitution of Anjuman-e-Araian",
            "text": "Complete constitution including all amendments up to 2024.",
            "language": "English and Urdu"
          },
          {
            "title": "Memorandum of Association",
            "text": "Official memorandum filed with the Registrar of Societies, Punjab.",
            "language": "English"
          },
          {
            "title": "Rules and Regulations",
            "text": "Supplementary rules governing day-to-day operations and conduct.",
            "language": "Urdu"
          }
        ],
        "fixed": true
      },
      {
        "key": "chapters_heading",
        "label": "Chapters heading",
        "type": "text",
        "value": "Chapter Overview"
      },
      {
        "key": "chapters",
        "label": "Chapters",
        "type": "items",
        "item": [
          {
            "key": "number",
            "label": "Number",
            "type": "text"
          },
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "number": "I",
            "title": "Name, Address and Objectives",
            "text": "Defines the official name, registered address, and founding objectives of the organization."
          },
          {
            "number": "II",
            "title": "Membership",
            "text": "Eligibility, categories of membership, registration process, fees, and rights of members."
          },
          {
            "number": "III",
            "title": "Central Executive Committee",
            "text": "Composition, powers, duties, election procedure, and term of the Central Executive Committee."
          },
          {
            "number": "IV",
            "title": "Office Bearers",
            "text": "Roles and responsibilities of the President, Vice Presidents, General Secretary, and Finance Secretary."
          },
          {
            "number": "V",
            "title": "District and Local Bodies",
            "text": "Formation, powers, and accountability of district, tehsil, and union council level bodies."
          },
          {
            "number": "VI",
            "title": "Women and Youth Wings",
            "text": "Structure and mandate of the Women's Wing and Youth Wing of the organization."
          },
          {
            "number": "VII",
            "title": "Finance and Accounts",
            "text": "Management of funds, audit requirements, financial year, and reporting obligations."
          },
          {
            "number": "VIII",
            "title": "Elections",
            "text": "Procedure for free, fair and transparent elections at all levels of the organization."
          },
          {
            "number": "IX",
            "title": "Amendments",
            "text": "Procedure for amending the constitution, requiring a two-thirds majority in General Assembly."
          },
          {
            "number": "X",
            "title": "Dissolution",
            "text": "Conditions under which the organization may be dissolved and disposal of assets."
          }
        ]
      }
    ],
    "note": "Upload the three PDF files in Site Settings, General."
  },
  {
    "id": "leadership-messages",
    "title": "Leadership Messages",
    "path": "/leadership-messages",
    "group": "About the Anjuman",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Leadership Messages",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Messages from the President and General Secretary of Anjuman-e-Araian Faisalabad"
      }
    ],
    "note": "The messages, names and photos are in Site Settings, Messages and people."
  },
  {
    "id": "founders",
    "title": "Founders and Patrons",
    "path": "/founders",
    "group": "Leadership pages",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Founders and Patrons",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Honouring those who built this organization from nothing"
      },
      {
        "key": "founders_heading",
        "label": "Founders heading",
        "type": "text",
        "value": "Founding Members (1947)"
      },
      {
        "key": "founders_text",
        "label": "Founders text",
        "type": "long",
        "value": "These pioneering individuals came together in the turbulent days of Pakistan's founding to establish a lasting institution for the Araian community."
      },
      {
        "key": "patrons_heading",
        "label": "Patrons heading",
        "type": "text",
        "value": "Distinguished Patrons"
      },
      {
        "key": "patrons_text",
        "label": "Patrons text",
        "type": "long",
        "value": "Our patrons have made extraordinary contributions that have shaped the organization and improved countless lives."
      }
    ],
    "note": "Add the people in Site Settings, Messages and people."
  },
  {
    "id": "ex-presidents",
    "title": "Ex-Presidents",
    "path": "/ex-presidents",
    "group": "Leadership pages",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Ex-Presidents",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Honouring the leaders who served before us"
      },
      {
        "key": "intro",
        "label": "Introduction",
        "type": "long",
        "value": "This record honours the presidents who have served the organisation. Profiles, tenure and achievements shown here are maintained by the Anjuman office."
      },
      {
        "key": "closing",
        "label": "Closing line",
        "type": "long",
        "value": "We honour the service of past leadership by preserving an accurate institutional record and continuing community work."
      }
    ],
    "note": "Add the people in Site Settings, Messages and people."
  },
  {
    "id": "advisory-board",
    "title": "Advisory Board",
    "path": "/advisory-board",
    "group": "Leadership pages",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Advisory Board",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Distinguished experts guiding our strategic direction"
      },
      {
        "key": "intro",
        "label": "Introduction",
        "type": "long",
        "value": "The Advisory Board comprises eminent personalities from diverse fields who volunteer their expertise to guide the organization's policies, programs, and strategic decisions."
      }
    ]
  },
  {
    "id": "cabinet",
    "title": "Executive Council",
    "path": "/cabinet",
    "group": "Leadership pages",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Executive Council",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Current office bearers and executive leadership"
      },
      {
        "key": "intro",
        "label": "Introduction",
        "type": "long",
        "value": "The current office bearers of Anjuman-e-Araian Faisalabad."
      }
    ],
    "note": "Office bearers are assigned in Governance & Operations."
  },
  {
    "id": "home",
    "title": "Home page",
    "path": "/",
    "group": "Main pages",
    "fields": [
      {
        "key": "slides",
        "label": "Slider text",
        "type": "items",
        "item": [
          {
            "key": "eyebrow",
            "label": "Small heading",
            "type": "text"
          },
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "eyebrow": "Unity • Welfare • Progress",
            "title": "Anjuman-e-Araian Faisalabad",
            "text": "Serving families through welfare, education and trusted community connections."
          },
          {
            "eyebrow": "One community, stronger together",
            "title": "Membership that connects",
            "text": "Join a verified member network, preserve your profile and access community services."
          },
          {
            "eyebrow": "Safe and confidential",
            "title": "Matrimonial services",
            "text": "A professionally managed proposal service for members and Araian families."
          }
        ]
      },
      {
        "key": "updates_eyebrow",
        "label": "Updates, small heading",
        "type": "text",
        "value": "Community updates"
      },
      {
        "key": "updates_heading",
        "label": "Updates heading",
        "type": "text",
        "value": "Latest Updates"
      },
      {
        "key": "leaders_eyebrow",
        "label": "Leadership, small heading",
        "type": "text",
        "value": "Community stewardship"
      },
      {
        "key": "leaders_heading",
        "label": "Leadership heading",
        "type": "text",
        "value": "Our Leadership"
      },
      {
        "key": "partners_eyebrow",
        "label": "Business partners, small heading",
        "type": "text",
        "value": "Our sponsors"
      },
      {
        "key": "partners_heading",
        "label": "Business partners heading",
        "type": "text",
        "value": "Our Business Partners"
      },
      {
        "key": "partners_text",
        "label": "Business partners text",
        "type": "long",
        "value": "Approved businesses that support the Anjuman. Member discounts and partner benefits are highlighted where available."
      },
      {
        "key": "about_eyebrow",
        "label": "About, small heading",
        "type": "text",
        "value": "About the Anjuman"
      },
      {
        "key": "about_heading",
        "label": "About heading",
        "type": "text",
        "value": "A Community Built on Service"
      },
      {
        "key": "about_cards",
        "label": "About cards",
        "type": "items",
        "item": [
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "title": "Our History",
            "text": "Learn about the community institution, its public service and its development in Faisalabad."
          },
          {
            "title": "Constitution",
            "text": "Access the constitution, memorandum and official governance documents from one place."
          },
          {
            "title": "Vision & Mission",
            "text": "See how welfare, education, unity and opportunity guide the organisation's work."
          }
        ],
        "fixed": true
      },
      {
        "key": "services_eyebrow",
        "label": "Services, small heading",
        "type": "text",
        "value": "Member support"
      },
      {
        "key": "services_heading",
        "label": "Services heading",
        "type": "text",
        "value": "Community Services"
      },
      {
        "key": "services_cards",
        "label": "Services cards",
        "type": "items",
        "item": [
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "title": "Membership",
            "text": "Apply online and manage your approved member profile."
          },
          {
            "title": "Matrimonial Service",
            "text": "Submit a private community matrimonial inquiry for admin review."
          },
          {
            "title": "Business Directory",
            "text": "Discover or submit member-owned businesses and offers."
          },
          {
            "title": "Overseas Network",
            "text": "Connect with Araian community chapters outside Pakistan."
          }
        ],
        "fixed": true
      },
      {
        "key": "join_heading",
        "label": "Membership heading",
        "type": "text",
        "value": "Your place is waiting"
      },
      {
        "key": "join_button",
        "label": "Membership button",
        "type": "text",
        "value": "Become a member"
      },
      {
        "key": "events_eyebrow",
        "label": "Events, small heading",
        "type": "text",
        "value": "Meet and participate"
      },
      {
        "key": "events_heading",
        "label": "Events heading",
        "type": "text",
        "value": "Upcoming Meetings & Events"
      },
      {
        "key": "videos_heading",
        "label": "Videos heading",
        "type": "text",
        "value": "Event Videos"
      }
    ],
    "note": "Slider pictures are in Media Gallery, Homepage Slider. News, events and leaders come from their own records."
  },
  {
    "id": "contact",
    "title": "Contact Us",
    "path": "/contact",
    "group": "Main pages",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Contact Us",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Official contact information for Anjuman-e-Araian Faisalabad"
      },
      {
        "key": "heading",
        "label": "Contact people heading",
        "type": "text",
        "value": "Get in Touch"
      },
      {
        "key": "people",
        "label": "Contact people",
        "type": "items",
        "item": [
          {
            "key": "role",
            "label": "Post",
            "type": "text"
          },
          {
            "key": "name",
            "label": "Name",
            "type": "text"
          },
          {
            "key": "phone",
            "label": "Phone",
            "type": "text"
          }
        ],
        "value": [
          {
            "role": "President",
            "name": "Dr M. Ahsanul Haq",
            "phone": "+92 301 866 5199"
          },
          {
            "role": "General Secretary",
            "name": "Dr Mian Saqib Rehman",
            "phone": "+92 300 865 5522"
          }
        ]
      },
      {
        "key": "offices_heading",
        "label": "Offices heading",
        "type": "text",
        "value": "Our Offices"
      },
      {
        "key": "form_heading",
        "label": "Form heading",
        "type": "text",
        "value": "Send a Message"
      },
      {
        "key": "sent_text",
        "label": "Text after a message is sent",
        "type": "long",
        "value": "Thank you for contacting us. We will respond within 24–48 hours."
      }
    ],
    "note": "Office addresses are in Site Settings, Offices and addresses."
  },
  {
    "id": "overseas",
    "title": "Overseas Members",
    "path": "/overseas",
    "group": "Main pages",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Overseas Members",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Araian community chapters around the world"
      },
      {
        "key": "first_chapter",
        "label": "First chapter year",
        "type": "text",
        "value": "2005"
      },
      {
        "key": "heading",
        "label": "Chapters heading",
        "type": "text",
        "value": "Our Global Chapters"
      },
      {
        "key": "intro",
        "label": "Chapters text",
        "type": "long",
        "value": "Wherever Araian community members go, they carry their values and their organization with them. Our overseas chapters provide a home away from home."
      },
      {
        "key": "join_heading",
        "label": "Invitation heading",
        "type": "text",
        "value": "Live Overseas? Join Your Local Chapter"
      },
      {
        "key": "join_text",
        "label": "Invitation text",
        "type": "long",
        "value": "If you are an Araian community member living abroad and don't see your country listed, you can register as an overseas member and help us establish a new chapter."
      },
      {
        "key": "join_email",
        "label": "Invitation email",
        "type": "text",
        "value": "overseas@anjumanearaian.org"
      }
    ],
    "note": "Chapters are in Site Settings, Overseas chapters."
  },
  {
    "id": "headings",
    "title": "Headings of other pages",
    "path": "",
    "group": "Main pages",
    "fields": [
      {
        "key": "updates_title",
        "label": "Updates & Events, title",
        "type": "text",
        "value": "Updates & Events",
        "required": true
      },
      {
        "key": "updates_subtitle",
        "label": "Updates & Events, line",
        "type": "text",
        "value": "Official announcements, news, activities, meetings, events, minutes and reports in one place"
      },
      {
        "key": "media_title",
        "label": "Gallery, title",
        "type": "text",
        "value": "Media Gallery",
        "required": true
      },
      {
        "key": "media_subtitle",
        "label": "Gallery, line",
        "type": "text",
        "value": "Event-wise photo albums and videos from Anjuman-e-Araian Faisalabad"
      },
      {
        "key": "media_heading",
        "label": "Gallery, albums heading",
        "type": "text",
        "value": "Event Albums"
      },
      {
        "key": "media_text",
        "label": "Gallery, albums text",
        "type": "long",
        "value": "Each event is kept in its own folder so photos and videos never mix with another event."
      },
      {
        "key": "business_title",
        "label": "Business Community, title",
        "type": "text",
        "value": "Business Community",
        "required": true
      },
      {
        "key": "business_subtitle",
        "label": "Business Community, line",
        "type": "text",
        "value": "Explore and support businesses run by our community members"
      },
      {
        "key": "business_heading",
        "label": "Business Community, invitation heading",
        "type": "text",
        "value": "Promote Your Business with Anjuman"
      },
      {
        "key": "business_text",
        "label": "Business Community, invitation text",
        "type": "long",
        "value": "Are you an Araian business owner? List your business in our official directory, offer exclusive discounts to our registered members, and reach thousands of families nationwide."
      },
      {
        "key": "business_value_heading",
        "label": "Business Community, benefits heading",
        "type": "text",
        "value": "How your company gets customers here"
      },
      {
        "key": "business_value_text",
        "label": "Business Community, benefits text",
        "type": "long",
        "value": "People buy from a name they know and trust. We put your company in front of our families, and we count how many of them open your page and contact you."
      },
      {
        "key": "business_step1_title",
        "label": "Benefit 1, heading",
        "type": "text",
        "value": "People see you"
      },
      {
        "key": "business_step1_text",
        "label": "Benefit 1, text",
        "type": "long",
        "value": "Your page, logo and posts are shown to Anjuman families on this website, in our WhatsApp groups and on our social media pages."
      },
      {
        "key": "business_step2_title",
        "label": "Benefit 2, heading",
        "type": "text",
        "value": "People trust you"
      },
      {
        "key": "business_step2_text",
        "label": "Benefit 2, text",
        "type": "long",
        "value": "The office checks your details before your company appears here with the name of the Anjuman."
      },
      {
        "key": "business_step3_title",
        "label": "Benefit 3, heading",
        "type": "text",
        "value": "People contact you"
      },
      {
        "key": "business_step3_text",
        "label": "Benefit 3, text",
        "type": "long",
        "value": "Call, WhatsApp and your scan code bring the customer straight to you. A member discount gives a reason to come to you first."
      },
      {
        "key": "business_step4_title",
        "label": "Benefit 4, heading",
        "type": "text",
        "value": "You see the result"
      },
      {
        "key": "business_step4_text",
        "label": "Benefit 4, text",
        "type": "long",
        "value": "You can see how many times your page was opened and how many people pressed Call or WhatsApp."
      },
      {
        "key": "bazaar_title",
        "label": "Araian Bazaar, title",
        "type": "text",
        "value": "Araian Bazaar"
      },
      {
        "key": "bazaar_subtitle",
        "label": "Araian Bazaar, line",
        "type": "text",
        "value": "Products, vehicles and services from businesses of our community"
      },
      {
        "key": "bazaar_heading",
        "label": "Araian Bazaar, invitation heading",
        "type": "text",
        "value": "Do you want to sell here?"
      },
      {
        "key": "bazaar_text",
        "label": "Araian Bazaar, invitation text",
        "type": "long",
        "value": "A business whose package includes the bazaar can add its products with photos and prices. Buyers call or message the seller directly."
      },
      {
        "key": "services_title",
        "label": "Services Directory, title",
        "type": "text",
        "value": "Services Directory",
        "required": true
      },
      {
        "key": "services_subtitle",
        "label": "Services Directory, line",
        "type": "text",
        "value": "Services offered by approved members of the Anjuman"
      },
      {
        "key": "services_heading",
        "label": "Services Directory, invitation heading",
        "type": "text",
        "value": "Do you offer a service?"
      },
      {
        "key": "services_text",
        "label": "Services Directory, invitation text",
        "type": "long",
        "value": "Approved members can list it from their member portal. The office reviews each listing before it appears here."
      },
      {
        "key": "matrimonial_title",
        "label": "Matrimonial, title",
        "type": "text",
        "value": "Matrimonial Help Desk",
        "required": true
      },
      {
        "key": "matrimonial_subtitle",
        "label": "Matrimonial, line",
        "type": "text",
        "value": "Private application status, official review and consent-controlled access"
      },
      {
        "key": "rishtas_title",
        "label": "Rishta Profiles, title",
        "type": "text",
        "value": "Rishta Profiles",
        "required": true
      },
      {
        "key": "rishtas_subtitle",
        "label": "Rishta Profiles, line",
        "type": "text",
        "value": "رشتوں کی مختصر پروفائلیں"
      },
      {
        "key": "register_title",
        "label": "Member Registration, title",
        "type": "text",
        "value": "Member Registration",
        "required": true
      },
      {
        "key": "register_subtitle",
        "label": "Member Registration, line",
        "type": "text",
        "value": "Join the Anjuman-e-Araian family"
      }
    ]
  },
  {
    "id": "footer",
    "title": "Header and footer",
    "path": "",
    "group": "Main pages",
    "fields": [
      {
        "key": "name",
        "label": "Name beside the logo",
        "type": "text",
        "value": "Anjuman-e-Araian",
        "required": true
      },
      {
        "key": "tagline",
        "label": "Line under the name",
        "type": "text",
        "value": "Faisalabad · Est. 1947"
      },
      {
        "key": "about",
        "label": "Footer text",
        "type": "long",
        "value": "Official community platform for membership, welfare, leadership, business networking, events and community services."
      },
      {
        "key": "copyright",
        "label": "Copyright name",
        "type": "text",
        "value": "Anjuman-e-Araian Faisalabad. All rights reserved."
      }
    ],
    "note": "The footer shows one address: the office marked for the footer in Offices and addresses."
  },
  {
    "id": "privacy",
    "title": "Privacy Policy",
    "path": "/privacy-policy",
    "group": "Policies",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Privacy Policy",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "How Anjuman-e-Araian Faisalabad handles personal information"
      },
      {
        "key": "intro",
        "label": "Introduction",
        "type": "long",
        "value": "This policy explains how information is collected, used, protected and retained across membership, business, matrimonial, governance, finance and other community services."
      },
      {
        "key": "updated",
        "label": "Last updated",
        "type": "text",
        "value": "28 September 2026",
        "help": "Change this date when you change the policy."
      },
      {
        "key": "sections",
        "label": "Sections",
        "type": "items",
        "item": [
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "title": "Information we collect",
            "text": "Depending on the service, we may collect identity and contact details, membership information, family information voluntarily supplied by the applicant, business information, private matrimonial profile data, uploaded photographs and documents, payment receipts, and records needed to operate Anjuman services."
          },
          {
            "title": "How we use information",
            "text": "Information is used to process applications, verify identity and eligibility, administer membership and services, maintain official records, review payments, communicate with applicants and members, prevent misuse, improve operations, and comply with lawful organizational obligations."
          },
          {
            "title": "Matrimonial and sensitive information",
            "text": "Matrimonial information, private photographs, contact details and supporting documents are handled as restricted information. Public visibility is limited by the privacy choices and approval workflow of the service. Compatibility tools are decision-support only and do not guarantee suitability."
          },
          {
            "title": "Payment records",
            "text": "Payment receipts and related verification records are used for finance review and audit. A submitted payment proof does not become an official ledger receipt until it is verified by authorized Finance/Accounts personnel."
          },
          {
            "title": "Sharing and access",
            "text": "Access is limited to authorized personnel according to their operational role. We do not sell personal information. Information may be disclosed when required by law, to protect users or the organization, or to service providers acting on our behalf under appropriate safeguards."
          },
          {
            "title": "Security and retention",
            "text": "We use access controls, restricted admin roles, audit records and technical safeguards appropriate to the service. Records are retained for as long as reasonably required for operational, legal, governance or audit purposes, after which they may be deleted or anonymized where appropriate."
          },
          {
            "title": "Your choices",
            "text": "You may request correction of inaccurate information, ask about the information associated with your account, or request review of privacy settings by contacting Anjuman through the official Contact page. Some official, audit or legal records may need to be retained."
          }
        ]
      }
    ]
  },
  {
    "id": "terms",
    "title": "Terms & Conditions",
    "path": "/terms",
    "group": "Policies",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Terms & Conditions",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Rules for using the official Anjuman digital platform"
      },
      {
        "key": "intro",
        "label": "Introduction",
        "type": "long",
        "value": "By using this website or submitting an application, you agree to provide accurate information and use the platform lawfully and respectfully."
      },
      {
        "key": "updated",
        "label": "Last updated",
        "type": "text",
        "value": "28 September 2026",
        "help": "Change this date when you change the policy."
      },
      {
        "key": "sections",
        "label": "Sections",
        "type": "items",
        "item": [
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "title": "Official platform",
            "text": "This website supports Anjuman-e-Araian Faisalabad services including membership, community information, business listings, matrimonial services, governance and finance administration. Availability of a feature does not create an automatic entitlement to approval or service."
          },
          {
            "title": "Applications and approvals",
            "text": "Membership, business listings, matrimonial profiles and other submissions may be reviewed, verified, returned for correction, approved, rejected, suspended or archived according to the relevant service rules and organizational authority."
          },
          {
            "title": "User responsibilities",
            "text": "You must not submit false, misleading, unlawful, abusive or unauthorized information; impersonate another person; upload material you do not have permission to use; attempt to bypass access controls; or misuse private information obtained through the platform."
          },
          {
            "title": "Accounts and access",
            "text": "You are responsible for maintaining control of your sign-in method and for activity performed through your account. Administrative access is role-based and may be changed or withdrawn when responsibilities change."
          },
          {
            "title": "Content and listings",
            "text": "Business and community listings are provided for information and networking. Anjuman may edit formatting, remove prohibited material, correct obvious errors, or withdraw content that conflicts with organizational rules or applicable law."
          },
          {
            "title": "Changes",
            "text": "Services and these terms may be updated as operational, security or legal requirements change. The latest published version applies from its stated update date."
          }
        ]
      }
    ]
  },
  {
    "id": "cookies",
    "title": "Cookie & Local Storage Policy",
    "path": "/cookie-policy",
    "group": "Policies",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Cookie & Local Storage Policy",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "How browser storage is used on this website"
      },
      {
        "key": "intro",
        "label": "Introduction",
        "type": "long",
        "value": "The website uses browser storage and similar technologies where necessary to provide secure sign-in, preserve form progress and operate site features."
      },
      {
        "key": "updated",
        "label": "Last updated",
        "type": "text",
        "value": "28 September 2026",
        "help": "Change this date when you change the policy."
      },
      {
        "key": "sections",
        "label": "Sections",
        "type": "items",
        "item": [
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "title": "Essential storage",
            "text": "Essential cookies or local storage may be used for authentication, session continuity, saved form drafts, security controls, interface preferences and preventing repeated setup steps."
          },
          {
            "title": "Analytics or advertising",
            "text": "The website counts visits as daily totals by page, country, source and type of device. It does not store the visitor's name, internet address or a personal history, and nothing is shared for advertising. If other optional analytics, advertising or similar measurement tools are introduced, they should be configured in accordance with applicable consent and disclosure requirements. Essential service storage is not used as a substitute for unnecessary tracking."
          },
          {
            "title": "Your controls",
            "text": "You can clear cookies and local storage through your browser settings. Doing so may sign you out, remove locally saved drafts or reset preferences."
          }
        ]
      }
    ]
  },
  {
    "id": "payments",
    "title": "Payment & Refund Policy",
    "path": "/payment-refund-policy",
    "group": "Policies",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Payment & Refund Policy",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "How fees, verification and refunds are handled"
      },
      {
        "key": "intro",
        "label": "Introduction",
        "type": "long",
        "value": "Only payment details shown on the official website or confirmed by authorized Anjuman personnel should be used for payments."
      },
      {
        "key": "updated",
        "label": "Last updated",
        "type": "text",
        "value": "28 September 2026",
        "help": "Change this date when you change the policy."
      },
      {
        "key": "sections",
        "label": "Sections",
        "type": "items",
        "item": [
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "title": "Payment verification",
            "text": "Uploading a receipt or payment proof creates a verification record only. It does not by itself mean that payment has been accepted. Finance/Accounts must verify the payment before it is posted to the official ledger."
          },
          {
            "title": "Incorrect or rejected proof",
            "text": "If a payment proof cannot be verified, the applicant may be asked to submit a corrected receipt or additional information. Rejected or pending proofs do not count as official revenue until verified."
          },
          {
            "title": "Internal transfers",
            "text": "Transfers between authorized Anjuman custodians or accounts are internal movements of the same organizational funds. They do not create new income or expense and are recorded separately for custody and audit purposes."
          },
          {
            "title": "Refund requests",
            "text": "Refund eligibility depends on the nature of the fee, the service status and the applicable organizational decision. Refund requests should be submitted through the Contact page with the payment reference and reason. Approval of a refund is not automatic unless required by applicable law or an expressly stated service rule."
          }
        ]
      }
    ]
  },
  {
    "id": "disclaimer",
    "title": "Website Disclaimer",
    "path": "/disclaimer",
    "group": "Policies",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Website Disclaimer",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Important information about website content and services"
      },
      {
        "key": "intro",
        "label": "Introduction",
        "type": "long",
        "value": "This website is an official digital platform of Anjuman-e-Araian Faisalabad, but published information should be read in its proper context."
      },
      {
        "key": "updated",
        "label": "Last updated",
        "type": "text",
        "value": "28 September 2026",
        "help": "Change this date when you change the policy."
      },
      {
        "key": "sections",
        "label": "Sections",
        "type": "items",
        "item": [
          {
            "key": "title",
            "label": "Title",
            "type": "text"
          },
          {
            "key": "text",
            "label": "Text",
            "type": "long"
          }
        ],
        "value": [
          {
            "title": "General information",
            "text": "News, notices, directories and community information are provided in good faith. Although reasonable efforts are made to keep information accurate, administrative records and official decisions take precedence where there is a discrepancy."
          },
          {
            "title": "Business directory",
            "text": "Listing a business does not constitute a guarantee, warranty or endorsement of its products or services. Users should make their own commercial decisions and checks."
          },
          {
            "title": "Matrimonial service",
            "text": "Compatibility indicators, profiles and introductions are facilitation tools only. They do not constitute a guarantee of compatibility, character, future conduct, marriage outcome or suitability. Participants and families remain responsible for their own verification and decisions."
          },
          {
            "title": "External links",
            "text": "Links to third-party websites or services are provided for convenience. Anjuman is not responsible for third-party content, availability, privacy practices or transactions."
          }
        ]
      }
    ]
  },
  {
    "id": "interviews-page",
    "title": "Interviews",
    "path": "/interviews",
    "group": "Main pages",
    "note": "The videos are in Site Settings, Interviews.",
    "fields": [
      {
        "key": "title",
        "label": "Page title",
        "type": "text",
        "value": "Interviews",
        "required": true
      },
      {
        "key": "subtitle",
        "label": "Line under the title",
        "type": "text",
        "value": "Conversations with Araian personalities"
      },
      {
        "key": "intro",
        "label": "Introduction",
        "type": "long",
        "value": "Watch interviews with members and personalities of the Araian community, recorded by Anjuman-e-Araian Faisalabad."
      },
      {
        "key": "empty_text",
        "label": "Text while there are no interviews",
        "type": "long",
        "value": "The first interviews will be published here soon."
      }
    ]
  }
];
