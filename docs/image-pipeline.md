# 이미지 생산 파이프라인 (7/17 확정 — 메인 루트)

## 메인 루트: Antigravity(구독 0원) + 자동 QC 게이트

```
① node scripts/gen-thumbs.cjs --prompts [slug...]   → qa/prompts.md (작업 지시서)
② Antigravity 에이전트: "qa/prompts.md 읽고 지시대로 생성 → qa/ingest-inbox/에 <slug>.png 저장"
③ node scripts/gen-thumbs.cjs --ingest qa/ingest-inbox → 적대 QC(1.5원/장) 통과분만 업로드·DB 연결
```

- 반려는 사유가 출력됨 → 해당 slug만 Antigravity에 재생성 지시.
- QC는 생성과 분리된 별도 모델(gemini-flash-latest)이 레시피(재료·조리스텝)와 대조 — 생성자가 자기 채점하지 않게 유지(적대성).
- 보조 루트: `gen-thumbs.cjs <slug...>` = API 직접 생성(기본 gemini-3.1-flash-lite-image ~60원/장, GEN_MODEL로 상위 티어). 급할 때만.
- 비용은 어드민 대시보드 "AI API 사용"에 일자별 자동 기록(0021). 정본은 구글 청구서.

## 확장 방침(위스키 7/17)
- 아이콘·배너 등 다른 시각 자산도 같은 루트(Antigravity 지시서→생성→검수→업로드)로 제작.
- 카테고리 아이콘: 어드민 카테고리 탭에서 PNG 업로드(0022, 이모지는 fallback). 톤앤매너 안 맞으면 전체 아이콘 교체 검토.
- 조리 스텝 사진(~400장)은 GSC 유입 데이터 확인 후 착수.
