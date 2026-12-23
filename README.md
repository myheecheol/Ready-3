# 희철티철 QR 제작 사이트

링크를 넣으면 QR코드를 만들어 주는 웹앱입니다. 설치나 빌드 없이 `index.html`을 브라우저로 열면 됩니다.

- 입력하는 즉시 QR 생성 (`https://`는 생략 가능)
- 색상, 이미지 크기, 오류 복원 수준 선택
- PNG·SVG 저장, 이미지 복사
- 링크 짧게 줄이기 ([is.gd](https://is.gd) 사용)
- QR은 브라우저 안에서 만들어집니다. 링크는 "링크 짧게 줄이기"를 눌렀을 때만 is.gd로 전송됩니다

## 파일

- `index.html`: 화면
- `style.css`: 디자인
- `app.js`: 동작
- `vendor/qrcode.js`: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 (MIT)
