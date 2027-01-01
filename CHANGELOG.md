# Changelog

## [0.25.0](https://github.com/pideoh/twinscript/compare/v0.24.0...v0.25.0) (2027-01-01)


### Features

* apply corrections from settings to transcripts made from a recording ([#273](https://github.com/pideoh/twinscript/issues/273)) ([6fd5f9d](https://github.com/pideoh/twinscript/commit/6fd5f9d714ed4ca49eab022586114ef5391397ed))
* correct the text of a line after a meeting ([#268](https://github.com/pideoh/twinscript/issues/268)) ([7459051](https://github.com/pideoh/twinscript/commit/7459051a2e07668924770a9c67bbde423688b1d7))
* estimate the cost of listening from the text recognized ([#277](https://github.com/pideoh/twinscript/issues/277)) ([10338af](https://github.com/pideoh/twinscript/commit/10338af33859966741c2df2e2975bab8cca264f6))
* make the lines, their speakers and translations from the recording in one action ([#275](https://github.com/pideoh/twinscript/issues/275)) ([678e941](https://github.com/pideoh/twinscript/commit/678e9419be4aa4309d21657c85340636e61d839f))


### Bug Fixes

* do not keep an import that was cancelled as its last line was translated ([#278](https://github.com/pideoh/twinscript/issues/278)) ([d033025](https://github.com/pideoh/twinscript/commit/d033025d39b08b627b5664fd626b1b607962ca0c))
* finish a long recording when several answers in a row are cut off ([#270](https://github.com/pideoh/twinscript/issues/270)) ([d76323a](https://github.com/pideoh/twinscript/commit/d76323a23c60b22e7e52f8f4ec2c34fe325bc8cf))
* send only the stretch that was cut off in very short parts ([#272](https://github.com/pideoh/twinscript/issues/272)) ([a246e1d](https://github.com/pideoh/twinscript/commit/a246e1ded1b93c52473dab16e160907f9fa03266))

## [0.24.0](https://github.com/pideoh/twinscript/compare/v0.23.0...v0.24.0) (2027-01-01)


### Features

* use the app without translation ([#261](https://github.com/pideoh/twinscript/issues/261)) ([b9ec55a](https://github.com/pideoh/twinscript/commit/b9ec55ac620cb30e18c6252f0e34966a1479bd49))

## [0.23.0](https://github.com/pideoh/twinscript/compare/v0.22.0...v0.23.0) (2026-12-19)


### Features

* add a speaker by hand, change a range of lines, and merge speakers ([#243](https://github.com/pideoh/twinscript/issues/243)) ([553d7e3](https://github.com/pideoh/twinscript/commit/553d7e3ee41134b8e4f69bb5c15393594a4a13f2))

## [0.22.0](https://github.com/pideoh/twinscript/compare/v0.21.0...v0.22.0) (2026-11-29)


### Features

* delete usage records, for one session or all of them ([#237](https://github.com/pideoh/twinscript/issues/237)) ([7cc96f7](https://github.com/pideoh/twinscript/commit/7cc96f73a50b93f6217b43bb322d79f4ee3c658b))
* make the tab's own action the one green button on the Summary and Questions tabs ([#240](https://github.com/pideoh/twinscript/issues/240)) ([e2b5b97](https://github.com/pideoh/twinscript/commit/e2b5b9738d138b9a2f85994ee9db1d9e239a2eb0))


### Bug Fixes

* summarize and question long meetings whole, and say when an answer was cut short ([#238](https://github.com/pideoh/twinscript/issues/238)) ([c5f5e05](https://github.com/pideoh/twinscript/commit/c5f5e0580278e3c73976f07a795547b2c7c5eb41))

## [0.21.0](https://github.com/pideoh/twinscript/compare/v0.20.0...v0.21.0) (2026-11-29)


### Features

* play back a session's recording, following the transcript ([#212](https://github.com/pideoh/twinscript/issues/212)) ([356a2ff](https://github.com/pideoh/twinscript/commit/356a2ff82a4b9904ea807b0a5cbddbf0e59695d3))
* summarize a seminar or lecture as detailed notes by topic ([#227](https://github.com/pideoh/twinscript/issues/227)) ([94f13de](https://github.com/pideoh/twinscript/commit/94f13de50be3e3e2e9721be071edc5f3441661f5))


### Bug Fixes

* send shorter parts of a recording after an answer comes back short ([#222](https://github.com/pideoh/twinscript/issues/222)) ([4844841](https://github.com/pideoh/twinscript/commit/4844841613bede8d27a321cad471ba374f3185a6))

## [0.20.0](https://github.com/pideoh/twinscript/compare/v0.19.0...v0.20.0) (2026-11-29)


### Features

* work out where a transcript's lines are in a session's recordings (logic) ([#207](https://github.com/pideoh/twinscript/issues/207)) ([0badfa9](https://github.com/pideoh/twinscript/commit/0badfa96fade8293b3fb31371a0e246f7fd0fd09))


### Bug Fixes

* go on from where an answer stops when a part of a recording comes back cut short or without speakers ([#210](https://github.com/pideoh/twinscript/issues/210)) ([81170b7](https://github.com/pideoh/twinscript/commit/81170b73312fd48070215ef5642e5989e37e847c))
* keep the timing of a recording when it is decoded, also across a gap in it ([#208](https://github.com/pideoh/twinscript/issues/208)) ([a485ce1](https://github.com/pideoh/twinscript/commit/a485ce13462f78966219b3bcb32b395ee49f6d43))

## [0.19.0](https://github.com/pideoh/twinscript/compare/v0.18.1...v0.19.0) (2026-11-29)


### Features

* show importing, speaker labels and rebuilding in the demo as in the app ([#202](https://github.com/pideoh/twinscript/issues/202)) ([446a775](https://github.com/pideoh/twinscript/commit/446a7754895e7bdf4cbdeb876432c769c4ec00b9))

## [0.18.1](https://github.com/pideoh/twinscript/compare/v0.18.0...v0.18.1) (2026-11-28)


### Bug Fixes

* keep keyboard focus on a session's button when the list is redrawn ([#196](https://github.com/pideoh/twinscript/issues/196)) ([5276b94](https://github.com/pideoh/twinscript/commit/5276b94417c97c5aafd04976875a242a674708f1))
* keep words in place and speakers consistent where parts of a recording join ([#199](https://github.com/pideoh/twinscript/issues/199)) ([962e1a4](https://github.com/pideoh/twinscript/commit/962e1a4a2e23a5470839ef1c6e6e428ab740896a))

## [0.18.0](https://github.com/pideoh/twinscript/compare/v0.17.0...v0.18.0) (2026-11-28)


### Features

* choose the languages of an audio file when importing it ([#189](https://github.com/pideoh/twinscript/issues/189)) ([59289a6](https://github.com/pideoh/twinscript/commit/59289a652b92974ddb84f34fcb4be29df8e917c7))
* give each band of the screen one meaning ([#183](https://github.com/pideoh/twinscript/issues/183)) ([fd26582](https://github.com/pideoh/twinscript/commit/fd26582828698b7511c7a839d16c8024e2bcede2))
* show the app's version and check for a newer one on request ([#180](https://github.com/pideoh/twinscript/issues/180)) ([87dbb3c](https://github.com/pideoh/twinscript/commit/87dbb3cb5fdc850e860e087af85fe6cbbef4af3c))


### Bug Fixes

* punctuate a transcript made from a recording when the service leaves punctuation out ([#186](https://github.com/pideoh/twinscript/issues/186)) ([72b6451](https://github.com/pideoh/twinscript/commit/72b6451827d7c9d4e27f428fd7ae94f0d434821b))
* rename a session in the desktop app ([#190](https://github.com/pideoh/twinscript/issues/190)) ([58fe87c](https://github.com/pideoh/twinscript/commit/58fe87ce5e50c697f6b5383f77c4979b9c77b9dc))

## [0.17.0](https://github.com/pideoh/twinscript/compare/v0.16.1...v0.17.0) (2026-11-27)


### Features

* make a session from an audio file, and decode recordings in pieces ([#176](https://github.com/pideoh/twinscript/issues/176)) ([2630cb7](https://github.com/pideoh/twinscript/commit/2630cb746095f079b8d6e450c5d3717124625a9d))
* rebuild a session's transcript from its recording ([#173](https://github.com/pideoh/twinscript/issues/173)) ([358825b](https://github.com/pideoh/twinscript/commit/358825b2aa2ebdfb7788177b8c8000008af8814e))

## [0.16.1](https://github.com/pideoh/twinscript/compare/v0.16.0...v0.16.1) (2026-11-27)


### Bug Fixes

* keep every character where a long utterance is split into sentences ([#168](https://github.com/pideoh/twinscript/issues/168)) ([b3f8a02](https://github.com/pideoh/twinscript/commit/b3f8a02c12f589ac57352e1e0ee71ef0f49efadc))

## [0.16.0](https://github.com/pideoh/twinscript/compare/v0.15.0...v0.16.0) (2026-11-27)


### Features

* answer questions about a meeting from its transcript (logic and storage) ([#163](https://github.com/pideoh/twinscript/issues/163)) ([c925159](https://github.com/pideoh/twinscript/commit/c92515930cd4478fbaa22ffda10c43ac9957f8d5))
* ask questions about a meeting ([#165](https://github.com/pideoh/twinscript/issues/165)) ([df07a6b](https://github.com/pideoh/twinscript/commit/df07a6bde6ec1ef46107fd22baa6e5741661d286))
* show the transcript and the summary in tabs ([#164](https://github.com/pideoh/twinscript/issues/164)) ([78e2221](https://github.com/pideoh/twinscript/commit/78e22214a4fd05b16d7e77a6f58e14eb645b078e))


### Bug Fixes

* capture every app's sound as PC audio on Windows ([#153](https://github.com/pideoh/twinscript/issues/153)) ([24ed398](https://github.com/pideoh/twinscript/commit/24ed398479c8684f10f86283189fa25837cb4477)), closes [#152](https://github.com/pideoh/twinscript/issues/152)

## [0.15.0](https://github.com/pideoh/twinscript/compare/v0.14.0...v0.15.0) (2026-11-25)


### Features

* retry a translation after a passing server error ([#150](https://github.com/pideoh/twinscript/issues/150)) ([8219a13](https://github.com/pideoh/twinscript/commit/8219a130744602b9e21c09efea62fe21b7fca5b0)), closes [#147](https://github.com/pideoh/twinscript/issues/147)


### Bug Fixes

* count listening time once while the usage dialog is open ([#136](https://github.com/pideoh/twinscript/issues/136)) ([91e3dac](https://github.com/pideoh/twinscript/commit/91e3dacda8fb42b2d4e05ace6dc284510e511a25)), closes [#128](https://github.com/pideoh/twinscript/issues/128)
* do not export or summarize before the saved sessions have loaded ([#137](https://github.com/pideoh/twinscript/issues/137)) ([63be8fd](https://github.com/pideoh/twinscript/commit/63be8fd62d0f653882659233d6c013ca1cb6fccb)), closes [#123](https://github.com/pideoh/twinscript/issues/123)
* do not offer speaker labels in the demo ([#138](https://github.com/pideoh/twinscript/issues/138)) ([793460b](https://github.com/pideoh/twinscript/commit/793460b62e768a0b205fc4cf5b992907785502d0)), closes [#130](https://github.com/pideoh/twinscript/issues/130)
* do not start before the saved sessions have loaded ([#121](https://github.com/pideoh/twinscript/issues/121)) ([3aecaad](https://github.com/pideoh/twinscript/commit/3aecaad9fed59a0f72bddc5386ad6c83ae9ed6f4))
* keep a deleted session deleted while work on it finishes ([#139](https://github.com/pideoh/twinscript/issues/139)) ([d8df8eb](https://github.com/pideoh/twinscript/commit/d8df8eb9350982749ccfcef35ff727a35253db33)), closes [#122](https://github.com/pideoh/twinscript/issues/122)
* say so when no translation comes back ([#151](https://github.com/pideoh/twinscript/issues/151)) ([fe373ff](https://github.com/pideoh/twinscript/commit/fe373ff8affbd481f1b8a5d6ef5b7f0d674aa561)), closes [#148](https://github.com/pideoh/twinscript/issues/148)
* stream the final translation after a sentence shown in several languages ([#134](https://github.com/pideoh/twinscript/issues/134)) ([8b502d4](https://github.com/pideoh/twinscript/commit/8b502d44e7be4a3341aba116aca355ca44a53a30)), closes [#132](https://github.com/pideoh/twinscript/issues/132)
* swap the two languages when one is set to the other's ([#146](https://github.com/pideoh/twinscript/issues/146)) ([4b521f4](https://github.com/pideoh/twinscript/commit/4b521f4f0c8f8c78a9504962634b4f0808aeaf19)), closes [#144](https://github.com/pideoh/twinscript/issues/144)

## [0.14.0](https://github.com/pideoh/twinscript/compare/v0.13.0...v0.14.0) (2026-11-25)


### Features

* say when a newer version is available ([#110](https://github.com/pideoh/twinscript/issues/110)) ([a73b31a](https://github.com/pideoh/twinscript/commit/a73b31a4fce816c7f281299bba29fcaa1066f68e))

## [0.13.0](https://github.com/pideoh/twinscript/compare/v0.12.0...v0.13.0) (2026-11-25)


### Features

* read translations aloud in three-language sessions ([#104](https://github.com/pideoh/twinscript/issues/104)) ([a6b4986](https://github.com/pideoh/twinscript/commit/a6b49862fe53537e83329f43cfeaa47ba7937b5c))

## [0.12.0](https://github.com/pideoh/twinscript/compare/v0.11.0...v0.12.0) (2026-11-23)


### Features

* label the speakers of a session from its recording ([#79](https://github.com/pideoh/twinscript/issues/79)) ([d7eba37](https://github.com/pideoh/twinscript/commit/d7eba37f4f94fcb027f42886dfb654d6f7438f75))
* make summaries from templates, as often as wanted, and keep them all ([#75](https://github.com/pideoh/twinscript/issues/75)) ([82ac269](https://github.com/pideoh/twinscript/commit/82ac269ce293de233a10fb4ecb67ecc3bc244ebf))
* show what each session used and an estimate of its cost ([#77](https://github.com/pideoh/twinscript/issues/77)) ([417f560](https://github.com/pideoh/twinscript/commit/417f56081ae922603368549a5fcccd060f4877f1))


### Bug Fixes

* keep the API key out of the live connection's address ([#74](https://github.com/pideoh/twinscript/issues/74)) ([abb3d6e](https://github.com/pideoh/twinscript/commit/abb3d6e0f75746386c0245000e6f8139921ee546))
* show the language codes of a saved session after it is opened again ([#78](https://github.com/pideoh/twinscript/issues/78)) ([d9235c0](https://github.com/pideoh/twinscript/commit/d9235c066f398f1475879eebb14164365c919813))

## [0.11.0](https://github.com/pideoh/twinscript/compare/v0.10.0...v0.11.0) (2026-11-23)


### Features

* keep a finished sentence's translation when it already covers the sentence ([#70](https://github.com/pideoh/twinscript/issues/70)) ([212b96d](https://github.com/pideoh/twinscript/commit/212b96d66cdc1a1536c6bac47fb634813e130b97))


### Performance

* save one sentence at a time and load transcripts only when a session is opened ([#71](https://github.com/pideoh/twinscript/issues/71)) ([806061e](https://github.com/pideoh/twinscript/commit/806061edd12b4d599c2dd88b1c73c8fddfa9a75b))

## [0.10.0](https://github.com/pideoh/twinscript/compare/v0.9.0...v0.10.0) (2026-11-23)


### Features

* extend the translation of a sentence in progress instead of rewriting it ([#69](https://github.com/pideoh/twinscript/issues/69)) ([a039ab5](https://github.com/pideoh/twinscript/commit/a039ab536fa97abb1ea53d9203e20d9a6201abc1))
* **tuning:** add steady, carry and chunk pacing strategies behind the debug switch ([#66](https://github.com/pideoh/twinscript/issues/66)) ([b283229](https://github.com/pideoh/twinscript/commit/b283229a689924e37f9b5f8b6485a093853703ae))


### Bug Fixes

* do not send a redundant thinking option to the default translation model ([b49176f](https://github.com/pideoh/twinscript/commit/b49176f424fc1c9fb4edbb233c1930f3f41f9d6a))

## [0.9.0](https://github.com/pideoh/twinscript/compare/v0.8.0...v0.9.0) (2026-11-23)


### Features

* lead every line with its language code and keep the header on one row ([#61](https://github.com/pideoh/twinscript/issues/61)) ([e8e704c](https://github.com/pideoh/twinscript/commit/e8e704cf176a3bd72be66555685aaae6b3b8611c))
* translate speech in an unselected language into all selected languages by default ([#57](https://github.com/pideoh/twinscript/issues/57)) ([24d64ab](https://github.com/pideoh/twinscript/commit/24d64ab9869b4c6038f64a9efd938b3152794f35))


### Bug Fixes

* keep three sentences in the caption area with a third language ([#55](https://github.com/pideoh/twinscript/issues/55)) ([95a3f36](https://github.com/pideoh/twinscript/commit/95a3f36afd4804d44716b02388b17426feb5820c))
* lead each translation with a short fixed-width language code ([#59](https://github.com/pideoh/twinscript/issues/59)) ([a733fda](https://github.com/pideoh/twinscript/commit/a733fda7e0ca31e2131cf09bcb26238f5174f1da))
* translate short Japanese interjections into the other language ([e710e7b](https://github.com/pideoh/twinscript/commit/e710e7b8208695047289e4ef84f803ca3c7842a5))
* translate short Japanese interjections into the other language ([e70c0d1](https://github.com/pideoh/twinscript/commit/e70c0d1072f16ac53513e05d127145ecc15948e0))
