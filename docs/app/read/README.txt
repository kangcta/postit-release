그림과 PDF 속 글자를 읽는 도구. 모두 이 폴더에 담아 두고 쓰며, 읽는 그림과 글자는 어디로도 보내지 않는다.
- tesseract.min.js, worker.min.js: tesseract.js 7.0.0, tesseract-core-simd-lstm.wasm.js: tesseract.js-core (Apache License 2.0, LICENSE-tesseract.txt)
- kor.traineddata: Tesseract의 한국어 자료 tessdata 4.0.0(정수판), gzip으로 줄인 것 (Apache License 2.0, LICENSE-tesseract.txt)
- pdf/: PDF.js 6.5.438 (Apache License 2.0, LICENSE-pdfjs.txt). 한국어 글자표(cmaps)와 기본 글꼴만 담음
- prep.js: 직접 만든 것. 표의 줄을 지우고 밝기를 고르게 한다
- pdf/fonts/LiberationSans-*.ttf: PDF.js가 담은 1.07.4(GPL) 대신 Liberation 2.1.5(SIL OFL 1.1, LICENSE_LIBERATION)를 넣음. PDF.js를 새로 받을 때 되돌리지 않는다
