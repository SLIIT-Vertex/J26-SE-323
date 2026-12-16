// Every word the practice screens show. English is the master list: the Sinhala and Tamil files must
// have exactly the same keys (the compiler checks it), and a test checks that the {placeholders}
// match. A key ending in .one / .other is a pair for one thing and for several.
// **double stars** make the words between them bold.

export const en = {
  // ---- common ------------------------------------------------------------------------------------
  "common.practice": "Practice",
  "common.tryAgain": "Try again",
  "common.loading": "Loading",
  "top.grade": "Grade {n}",
  "top.learner": "Learner",

  // ---- settings ----------------------------------------------------------------------------------
  "settings.title": "Settings",
  "settings.language": "Language",
  "settings.done": "Done",
  "settings.note":
    "This changes the words on the practice pages, and the language of the next weekly paper you make (Sinhala or Tamil). With English, the paper is in the child's own language.",

  // ---- counts ------------------------------------------------------------------------------------
  "count.questions.one": "{n} question",
  "count.questions.other": "{n} questions",
  "count.pages.one": "{n} page",
  "count.pages.other": "{n} pages",

  // ---- paper wording -----------------------------------------------------------------------------
  "status.generated": "Ready to print",
  "status.partially_uploaded": "Photos in progress",
  "status.graded": "Marked",
  "status.needs_review": "Needs you",
  "status.confirmed": "Done",
  "status.cancelled": "Cancelled",
  "paper.title.diagnostic": "First check-up paper",
  "paper.title.practice": "Practice paper",
  "result.correct": "Correct",
  "result.wrong": "Not correct",
  "result.blank": "Left blank",
  "print.note": "Print at **100%** size. Do not cut off the four black squares.",

  // ---- the practice page (weekly paper) ---------------------------------------------------------
  "home.title": "Weekly paper",
  "home.checking": "Checking this week",
  "home.wait.title": "Your first paper is on its way",
  "home.day.one": "day",
  "home.day.other": "days",
  "home.make.button": "Make this week's paper",
  "home.make.busy": "Making your paper… a few seconds",
  "home.openPdf": "Open PDF to print",
  "home.open": "Open the paper",
  "home.pastPapers.title": "Past papers",
  "home.skills.title": "My skills",

  // ---- one paper: print it, photograph the pages ---------------------------------------------------
  "detail.fallbackTitle": "Paper",
  "detail.opening": "Opening the paper",
  "detail.step.print": "Print",
  "detail.step.photos": "Photos",
  "detail.printed": "I have printed it",
  "detail.guide.2": "All four black squares must be inside the picture.",
  "detail.cancelled": "This paper was cancelled.",
  "detail.seeResults": "See the results",
  "page.pageOf": "Page {page} of {total}",
  "page.state.empty": "No photo yet",
  "page.state.checking": "Checking…",
  "page.state.retake": "Retake needed",
  "page.state.review": "Needs you",
  "page.state.done": "Marked",
  "page.state.problem": "Try again",
  "page.retakeDefault": "We could not use this photo. Please retake it.",
  "page.problemText": "Something went wrong with this photo. Please take it again.",
  "page.take": "Take photo",
  "page.sending": "Sending…",
  "page.choose": "Choose photo",
  "page.takeAria": "Take a photo of page {n}",
  "page.chooseAria": "Choose a photo of page {n}",

  // ---- review of unclear answers -------------------------------------------------------------------
  "review.title": "Unclear answers",
  "review.pageKicker": "Page {n}",
  "review.opening": "Opening the page",
  "review.backToPaper": "Back to the paper",
  "review.nothingWaiting": "Nothing is waiting for you on this page.",
  "review.question": "Question {n}",
  "review.manyAnswers":
    "This question has {n} answers. Fill in each one in the order it is printed: top to bottom, then left to right.",
  "review.othersClear": " The others were read clearly.",
  "review.partTitle": "Answer {n} of {total}",
  "review.pictureGone": "This picture is no longer kept.",
  "review.shrink": "Shrink the picture",
  "review.enlarge": "Enlarge the picture",
  "review.pictureAlt": "Question {n} as photographed",
  "review.hintShrink": "Tap to shrink",
  "review.hintEnlarge": "Tap to enlarge",
  "review.yes": "Yes",
  "review.no": "No",
  "review.whichOption": "Which option did your child mark?",
  "review.whatWrote": "What did your child write?",
  "review.noAnswer": "No answer",
  "review.sameAsRead": "Same as we read",
  "review.weRead": "We read:",
  "review.confirmBlanks.one": "1 answer will be saved as “No answer”. Is that right?",
  "review.confirmBlanks.other": "{n} answers will be saved as “No answer”. Is that right?",
  "review.goBack": "Go back",
  "review.next": "Next",
  "review.saveAnyway": "Save anyway",
  "review.save": "Save answers",
  "review.saving": "Saving…",

  // ---- results of a paper --------------------------------------------------------------------------
  "report.title": "Results",
  "report.back": "The paper",
  "report.gathering": "Gathering the results",
  "report.waiting.one": "1 answer is waiting for you before the results are complete.",
  "report.waiting.other": "{n} answers are waiting for you before the results are complete.",
  "report.reviewPage": "Review page {n}",
  "report.nothingMarked": "Nothing is marked yet.",
  "report.summary": "{marked} of {questions} questions marked",
  "report.splitAria": "{correct} correct, {wrong} not correct, {blank} blank",
  "report.photoAlt": "Question {n} with your child's writing",
  "report.written": "Written:",
  "report.nothing": "nothing",
  "report.answerList": "Answer list",
  "report.answerListNote": "Only for the questions above. Look after your child has tried them again.",
  "report.qShort": "Q{n}",
  "report.photosKept": "Photos of these pages are kept until {date}, then deleted.",

  // ---- past papers ---------------------------------------------------------------------------------
  "history.title": "Past papers",
  "history.opening": "Opening past papers",
  "history.empty": "No papers yet. This week's paper is on the practice page.",
  "history.complete": "Complete",
  "history.noPagesMarked": "No pages have been marked yet.",
  "history.score": "{correct} of {marked} correct",

  // ---- my skills -----------------------------------------------------------------------------------
  "skills.working": "Working out the skills",
  "skills.barNote": "Each bar is the chance of answering a medium paper question correctly.",
  "skills.notEnough": "Not enough questions yet",
  "skills.notEnoughAnswered": "Not enough questions yet ({n} answered)",
  "skills.measured": "{measured} of {total} measured",
  "area.APT.name": "Aptitude",
  "area.MAT.name": "Maths",
  "area.LAN.name": "Language",
  "area.ENV.name": "Environment",

  // ---- the learner is missing (development) ---------------------------------------------------------
  "missing.title": "Learner not set up",
  "missing.kicker": "Development setup",
  "missing.heading": "This database has no learner with this id",
  "missing.body":
    "Until there is a login, the game and the papers share one development learner. It has to exist in the database before either can save anything.",
  "missing.create": "Create it once, in the backend folder:",
  "missing.other":
    "To use another learner for both the game and the papers, set VITE_MOBILE_LEARNING_LEARNER_ID and restart the frontend.",

  // ---- what a parent is told when something goes wrong ----------------------------------------------
  "error.network": "We could not reach MindBridge. Check your connection and try again.",
  "error.not_found": "We could not find that.",
  "error.paper_cancelled": "This paper was cancelled.",
  "error.photo_too_large": "That photo is too big. Please try a smaller one.",
  "error.unreadable_image": "We could not open that photo. Please take it again.",
  "error.page_already_graded": "This page has already been marked.",
  "error.page_in_progress": "Some answers on this page already count. Please finish the unclear ones first.",
  "error.photos_removed": "This picture is no longer kept.",
  "error.not_eligible_yet": "The weekly paper opens after the first week in the app.",
  "error.server": "Something went wrong on our side. Please try again.",
  "failure.markers_missing":
    "We could not see all four black squares. Please retake the photo and keep every corner in the picture.",
  "failure.low_match":
    "We could not match this photo to the printed page. Lay the page flat in good light and try again.",
  "failure.blurry": "The photo is blurry. Hold the phone steady and retake it.",
  "failure.wrong_paper": "This looks like a different paper. Please photograph the right one.",
  "failure.wrong_page": "This looks like a different page. Please check the page number.",
  "failure.internal": "Something went wrong on our side. Please try again in a moment.",
  "failure.default": "We could not use this photo. Please retake it.",
} as const;

export type MessageKey = keyof typeof en;
