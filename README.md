**함가보이소** — 지역을 고르면 주말에 갈 만한 여행지를 카드와 지도로 보여 주는 웹 앱

공개 사이트: https://m32k.github.io/weekend-places/

## 데이터 검사

PR을 올리면 GitHub Actions가 `data/places.json`을 자동으로 검사합니다.

- 모든 장소에 `region`·`name`·`desc`가 있는지
- `region`이 맨 위 `regions` 목록에 있는 지역인지 (오타가 나면 어느 탭에도 안 나와요)
- `indoor`가 `true` 또는 `false`인지
- `image`가 있으면 실제로 이미지로 열리는지 (인터넷 주소 또는 저장소 안 그림 파일)

내 컴퓨터에서도 똑같이 돌려 볼 수 있습니다.

```bash
python3 scripts/check_places.py
```

열리지 않는 이미지는 `--fix`를 붙이면 임시 그림(`images/placeholder.svg`)으로 바뀝니다.
