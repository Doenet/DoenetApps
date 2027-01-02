import { AssignmentViewer } from "./AssignmentViewer";

const loaderData = {
  assignmentFound: true,
  type: "singleDoc",
  assignment: { contentId: "assignment1", name: "Homework 1" },
  doenetML: "<p>Hello</p>",
  doenetmlVersion: { fullVersion: "0.7.0" },
  code: "123456",
  initialScore: 0,
  initialScoreNumberByItem: null,
  latestAttemptScore: 0,
  latestAttemptScoreNumberByItem: null,
  itemAttemptNumbers: [],
  attemptNumber: 1,
  loadedScore: false,
};

/**
 * Mount the page, ask it for saved work as the viewer does, and yield its
 * answer.
 */
function requestState() {
  // Keep the real viewer from loading: the test itself sends the request.
  cy.intercept("https://cdn.jsdelivr.net/**", { body: "" });

  cy.mount(<AssignmentViewer />, {
    loaderData,
    outletContext: { user: { userId: "student1", isAnonymous: false } },
  });
  cy.contains("Homework 1").should("be.visible");

  return cy.window().then(
    (win) =>
      new Cypress.Promise<any>((resolve) => {
        win.addEventListener("message", (event) => {
          if (event.data.subject === "SPLICE.getState.response") {
            resolve(event.data);
          }
        });
        win.postMessage({ subject: "SPLICE.getState", message_id: "request1" });
      }),
  );
}

describe(
  "AssignmentViewer answering SPLICE.getState",
  { tags: ["@group4"] },
  () => {
    // The two shapes `loadState` gives when there is no saved work: no attempt
    // at all, and an attempt whose state has not been saved yet.
    for (const [name, body] of [
      ["there is no attempt", { loadedState: false }],
      [
        "the attempt has no state",
        { loadedState: true, attemptNumber: 1, state: null, items: [] },
      ],
    ] as const) {
      it(`answers with a null state when ${name}`, () => {
        cy.intercept("GET", "/api/score/loadState*", { body });

        requestState().should("deep.equal", {
          subject: "SPLICE.getState.response",
          message_id: "request1",
          state: null,
        });
      });
    }

    it("answers with the saved work, including item states", () => {
      cy.intercept("GET", "/api/score/loadState*", {
        body: {
          loadedState: true,
          attemptNumber: 2,
          state: JSON.stringify({ cid: "abc" }),
          items: [{ itemAttemptNumber: 3, state: JSON.stringify({ x: 1 }) }],
        },
      });

      requestState().should("deep.equal", {
        subject: "SPLICE.getState.response",
        message_id: "request1",
        state: {
          cid: "abc",
          itemAttemptNumbers: [3],
          doenetStates: [{ x: 1 }],
        },
      });
    });

    it("answers with an error when loading fails", () => {
      cy.intercept("GET", "/api/score/loadState*", { statusCode: 500 });

      requestState().should("deep.equal", {
        subject: "SPLICE.getState.response",
        message_id: "request1",
        error: { code: 1, message: "Server error loading page state." },
      });
    });
  },
);
