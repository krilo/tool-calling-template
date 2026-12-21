Tried to approach this as a fairly straight forward assignment without getting too in the weeds around brand, creativity or uniqness. Instead hoping to deliver a tight, understandable and clear user-experience. 

Some notes:

- I'm assuming the user is here knowing what they want to achive, they've used this tool before. There is little guidance before expecting the user to give input.
- As you'll notice I used the `@intentface/ui` library for a lot of the heavy lifting. It was a delight to work with.
- For the typography I kept it very simple, using the [Lars](https://bold-decisions.biz/Typefaces/Lars) font-face in two weights. It can handle both headlines, text and UI copy quite well.
- The one more fun thing I tried was to give the background some light motion for when its "thinking" and then settling once its the users turn.

For AX-decisions specifically, I tried to keep a balance of open questions and a UI driven decisions making. A lot borrowed from the ui library and from existing chat-experiences but best practises are often best practises for a reason. You can get through the flow with just one or two text inputs and the rest can be done swiftly through UI if the user prefers. 

Every state should have a clear indication if something is needed from the user or if we're waiting for a tool-call or model response.

I went back and forth on if the sidebar should be avaliable to the user while in a empty state or not and ultimatly decided not to have it be open until we actually have a proposal.

The cards are at the mercy of the Event logos and their colors which for most works pretty good. I experimented with using the event imagery too but they were [too inconsistent](https://tool-calling-template-rose.vercel.app/components/cards). (Test unchecking the Logos only checkmark)

The exercise was good fun, I probably hit 3 hours total + documentation and notes.
