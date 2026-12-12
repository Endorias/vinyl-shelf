// Your collection. Each entry is one record; add, edit or delete as you like.
//   cover: an image address, or a file such as "covers/my-album.jpg" (ideally square)
//   sides: tracks per side as ["Title", "m:ss", "Spotify track id"].
//          Add C and D for double albums. Length and id are optional.
// To find a track id: in Spotify choose Share > Copy Song Link, then take
// the part after /track/ and before any "?".
const records = [
  {
    title: "Rumours",
    artist: "Fleetwood Mac",
    year: 1977,
    cover: "https://i.scdn.co/image/ab67616d0000b27357df7ce0eac715cf70e519a7",
    sides: {
      A: [
        ["Second Hand News", "2:56", "0hlniElQOr5tvSKBaSpAQi"],
        ["Dreams", "4:18", "5TDZyWDfbQFQJabbPwImVY"],
        ["Never Going Back Again", "2:14", "2TJqhMuTx2eMun7MMQVIFy"],
        ["Don't Stop", "3:13", "4bEb3KE4mSKlTFjtWJQBqO"],
        ["Go Your Own Way", "3:44", "07GvNcU1WdyZJq3XxP0kZa"],
        ["Songbird", "3:21", "2JoUtztTqCN4ZhmbRDGPIL"],
      ],
      B: [
        ["The Chain", "4:30", "7Dm3dV3WPNdTgxoNY7YFnc"],
        ["You Make Loving Fun", "3:34", "28H3wOEKsaEa8NBEYCLl4j"],
        ["I Don't Want to Know", "3:17", "6mGTiazKYI1BHT2uc9wTUL"],
        ["Oh Daddy", "3:56", "3D8bcwMmgPR5ZnpL52rY1q"],
        ["Gold Dust Woman", "4:56", "2w3ScXudq4aD3K5HFO5xvx"],
      ],
    },
  },
  {
    title: "The Dark Side of the Moon",
    artist: "Pink Floyd",
    year: 1973,
    cover: "https://i.scdn.co/image/ab67616d0000b273db216ca805faf5fe35df4ee6",
    sides: {
      A: [
        ["Speak to Me", "1:04", "574y1r7o2tRA009FW0LE7v"],
        ["Breathe (In the Air)", "2:50", "2ctvdKmETyOzPb2GiJJT53"],
        ["On the Run", "3:36", "73OIUNKRi2y24Cu9cOLrzM"],
        ["Time", "7:03", "3TO7bbrUKrOSPGRTB5MeCz"],
        ["The Great Gig in the Sky", "4:44", "2TjdnqlpwOjhijHCwHCP2d"],
      ],
      B: [
        ["Money", "6:20", "0vFOzaXqZHahrZp6enQwQb"],
        ["Us and Them", "7:53", "1TKTiKp3zbNgrBH2IwSwIx"],
        ["Any Colour You Like", "3:26", "6FBPOJLxUZEair6x4kLDhf"],
        ["Brain Damage", "3:50", "05uGBKRCuePsf43Hfm0JwX"],
        ["Eclipse", "2:07", "1tDWVeCR9oWGX8d5J9rswk"],
      ],
    },
  },
  {
    title: "Thriller",
    artist: "Michael Jackson",
    year: 1982,
    cover: "https://i.scdn.co/image/ab67616d0000b27332a7d87248d1b75463483df5",
    sides: {
      A: [
        ["Wanna Be Startin' Somethin'", "6:03", "1hu2s7qkm5bo03eODpRQO3"],
        ["Baby Be Mine", "4:20", "6XYbMGvtl6tlPoGWaiH7EY"],
        ["The Girl Is Mine (with Paul McCartney)", "3:42", "4IT6vDuKprKl6jyVndlY8V"],
        ["Thriller", "5:59", "2LlQb7Uoj1kKyGhlkBf9aC"],
      ],
      B: [
        ["Beat It", "4:18", "3BovdzfaX4jb5KFQwoPfAw"],
        ["Billie Jean", "4:54", "7J1uxwnxfQLu4APicE5Rnj"],
        ["Human Nature", "4:06", "4cgjA7B4fJBHyB9Ya2bu0t"],
        ["P.Y.T. (Pretty Young Thing)", "3:58", "1CgmY8fVN7kstVDZmsdM5k"],
        ["The Lady in My Life", "4:58", "07L1pzoVerhRSSaDGZHrKy"],
      ],
    },
  },
  {
    title: "Abbey Road",
    artist: "The Beatles",
    year: 1969,
    cover: "https://i.scdn.co/image/ab67616d0000b273dc30583ba717007b00cceb25",
    sides: {
      A: [
        ["Come Together", "4:20", "2EqlS6tkEnglzr7tkKAAYD"],
        ["Something", "3:02", "0pNeVovbiZHkulpGeOx1Gj"],
        ["Maxwell's Silver Hammer", "3:28", "2S8xyNRJX1XQdo3qnTuovI"],
        ["Oh! Darling", "3:27", "2mxByJWOajjiVsLWjNXvDJ"],
        ["Octopus's Garden", "2:51", "0suLngfo7rJoetk7Ub6N8l"],
        ["I Want You (She's So Heavy)", "7:47", "3Z25k4ZF6QENy2d9YatsM5"],
      ],
      B: [
        ["Here Comes The Sun", "3:06", "6dGnYIeXmHdcikdzNNDMm2"],
        ["Because", "2:46", "1rxoyGj1QuPoVi8fOft1Kt"],
        ["You Never Give Me Your Money", "4:03", "1jOLTO379yIu9aMnCkpMQl"],
        ["Sun King", "2:26", "4nwKdZID1ht0lDBJ5h2p87"],
        ["Mean Mr Mustard", "1:07", "4JOyMhad5dD81uGYLGgKrS"],
        ["Polythene Pam", "1:13", "1FTCA6wQwulQFokDddKE68"],
        ["She Came In Through The Bathroom Window", "1:59", "2jtUGFsqanQ82zqDlhiKIp"],
        ["Golden Slumbers", "1:32", "01SfTM5nfCou5gQL70r6gs"],
        ["Carry That Weight", "1:36", "5eZrW59C3UgBhkqNlowEID"],
        ["The End", "2:22", "5aHHf6jrqDRb1fcBmue2kn"],
        ["Her Majesty", "0:26", "6UCFZ9ZOFRxK8oak7MdPZu"],
      ],
    },
  },
  {
    title: "Nevermind",
    artist: "Nirvana",
    year: 1991,
    cover: "https://i.scdn.co/image/ab67616d0000b273e175a19e530c898d167d39bf",
    sides: {
      A: [
        ["Smells Like Teen Spirit", "5:02", "5ghIJDpPoe3CfHMGu71E6T"],
        ["In Bloom", "4:15", "30HCB1FoE77IfGRyNv4eFq"],
        ["Come As You Are", "3:39", "4P5KoWXOxwuobLmHXLMobV"],
        ["Breed", "3:04", "5mJGLBNJM0GULqAoL5mb9C"],
        ["Lithium", "4:17", "2YodwKJnbPyNKe8XXSE9V7"],
        ["Polly", "2:54", "3tlXDvaNrrOmdvG0XVUOcv"],
      ],
      B: [
        ["Territorial Pissings", "2:23", "2jmVGWe4MYY1zAAzpFHHcC"],
        ["Drain You", "3:44", "5Ddlk6C2JVxb1SReZ6O1wk"],
        ["Lounge Act", "2:36", "7glld4kxYHp61zIPtSVHNk"],
        ["Stay Away", "3:31", "4l012k8ZcAdVbUvZ4kae5Q"],
        ["On A Plain", "3:14", "651koV4RRMMX6NDbW1ElwP"],
        ["Something In The Way", "3:52", "1nFtiJxYdhtFfFtfXBv06s"],
      ],
    },
  },
  {
    title: "Kind of Blue",
    artist: "Miles Davis",
    year: 1959,
    cover: "https://i.scdn.co/image/ab67616d0000b273387a29c90de3b2398c29c34f",
    sides: {
      A: [
        ["So What", "9:08", "7q3kkfAVpmcZ8g6JUThi3o"],
        ["Freddie Freeloader", "9:48", "3NvYPUNu6nwQgN31UnoDbn"],
        ["Blue in Green", "5:36", "6bP4GyrKNbcKPMDqWJqpxI"],
      ],
      B: [
        ["All Blues", "11:33", "0TUa7gBg7LJH6B8dkNVioU"],
        ["Flamenco Sketches", "9:21", "3R3fcrKaeBr3U6s9R2belr"],
      ],
    },
  },
  {
    title: "Random Access Memories",
    artist: "Daft Punk",
    year: 2013,
    cover: "https://i.scdn.co/image/ab67616d0000b2739b9b36b0e22870b9f542d937",
    sides: {
      A: [
        ["Give Life Back to Music", "4:35", "0dEIca2nhcxDUV8C5QkPYb"],
        ["The Game of Love", "5:22", "3ctALmweZBapfBdFiIVpji"],
        ["Giorgio by Moroder", "9:05", "0oks4FnzhNp5QPTZtoet7c"],
      ],
      B: [
        ["Within", "3:49", "7Bxv0WL7UC6WwQpk9TzdMJ"],
        ["Instant Crush (feat. Julian Casablancas)", "5:38", "2cGxRwrMyEAp8dEbuZaVv6"],
        ["Lose Yourself to Dance (feat. Pharrell Williams)", "5:54", "5CMjjywI0eZMixPeqNd75R"],
      ],
      C: [
        ["Touch (feat. Paul Williams)", "8:19", "7oaEjLP2dTJLJsITbAxTOz"],
        ["Get Lucky (feat. Pharrell Williams and Nile Rodgers)", "6:10", "69kOkLUCkxIZYexIgSG8rq"],
        ["Beyond", "4:50", "0k1xMUwn9sb7bZiqdT9ygx"],
      ],
      D: [
        ["Motherboard", "5:42", "79koEJRtKOOGJ0VSAF3FMk"],
        ["Fragments of Time (feat. Todd Edwards)", "4:40", "0IedgQjjJ8Ad4B3UDQ5Lyn"],
        ["Doin' it Right (feat. Panda Bear)", "4:11", "36c4JohayB9qd64eidQMBi"],
        ["Contact", "6:24", "2KHRENHQzTIQ001nlP9Gdc"],
      ],
    },
  },
  {
    title: "OK Computer",
    artist: "Radiohead",
    year: 1997,
    cover: "https://i.scdn.co/image/ab67616d0000b273c8b444df094279e70d0ed856",
    sides: {
      A: [
        ["Airbag", "4:48", "7c378mlmubSu7NGkLFa4sN"],
        ["Paranoid Android", "6:27", "6LgJvl0Xdtc73RJ1mmpotq"],
        ["Subterranean Homesick Alien", "4:28", "2CVV8PtUYYsux8XOzWkCP0"],
      ],
      B: [
        ["Exit Music (For A Film)", "4:27", "0z1o5L7HJx562xZSATcIpY"],
        ["Let Down", "5:00", "2fuYa3Lx06QQJAm0MjztKr"],
        ["Karma Police", "4:24", "63OQupATfueTdZMWTxW03A"],
      ],
      C: [
        ["Fitter Happier", "1:57", "6wnmRxEbwUK7WLyUtiRuT7"],
        ["Electioneering", "3:51", "0gTRROuntlrPQ64W3J2Etv"],
        ["Climbing Up the Walls", "4:45", "2PDQReEXBViVwkrbQ34vd7"],
      ],
      D: [
        ["No Surprises", "3:49", "10nyNJ6zNy2YVYLrcwLccB"],
        ["Lucky", "4:19", "14xj58ZexBaEaHARb11Cqs"],
        ["The Tourist", "5:27", "1UuaWKypSkIHxFZD03zw4m"],
      ],
    },
  },
];
