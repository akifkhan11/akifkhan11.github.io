/* ==========================================================================
   STATS — THE ONE PLACE TO UPDATE NUMBERS AND PUBLIC LINKS
   --------------------------------------------------------------------------
   Every number on the site is read from this object.
   Change a value here and the site updates itself.
   Last checked: Dec 2026. Do not add numbers that are not real.
   ========================================================================== */
const STATS = {
  youtube: {
    name: 'Corelith',
    handle: '@corelith-cd',
    subscribers: 253,     // subscribers on 25 Dec 2026
    videos: 100,          // videos posted by Dec 2026
    topics: 5,            // Games, Coding, Chess, Visuals, Logos
    elo: 350,             // chess ELO reached (kept for later, not shown on the front page)
    eloGoal: 500,         // next goal
    asOf: 'Dec 2026'
  },
  serviceHours: 80,       // National Honor Society service hours (shown with a plus sign)
  // Photo slots. Leave these empty until the photo file is added to assets/.
  // Then put the path here, for example 'assets/akif-photo.jpg'.
  photos: {
    about: '',
    squad: ''
  },
  soccer: { wins: 7, losses: 1, draws: 2 },
  // The only three public links on this site.
  links: {
    madadh: 'https://arslanzeyakhan.github.io/madadh-site/',
    youtube: 'https://www.youtube.com/@corelith-cd',
    github: 'https://github.com/akifkhan11'
  }
};

/* Make it reachable from every script on the page. */
window.STATS = STATS;
