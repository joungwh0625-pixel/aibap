-- 0024: 다이어리 사진 업로드 정책 [다이어리 v2] — images 버킷은 admin 전용 쓰기(0007)라 회원 일기 사진용 경로 개방
-- 경로 규약: diary/{auth.uid}/{date}-{ts}.jpg — 본인 폴더에만 쓰기/삭제. 읽기는 버킷 public(URL 엔트로피 의존, 비공개 버킷 전환은 보류원장)
drop policy if exists img_diary_insert on storage.objects;
create policy img_diary_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = 'diary' and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists img_diary_delete on storage.objects;
create policy img_diary_delete on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = 'diary' and (storage.foldername(name))[2] = auth.uid()::text);
