import { useNavigate } from 'react-router-dom'
import { Baby, Plus, Pencil, Check } from 'lucide-react'
import { useChildren, switchChild, getActiveChildId } from '../lib/childStore'
import { useAuth } from '../lib/authStore'
import { ageLabel } from '../lib/monthStage'

/** 아이 전환 메뉴 항목 [0023 다자녀] — TopBar(모바일)·GNB(데스크탑) 칩 드롭다운 공용.
 *  아이 목록(활성 표시·탭 전환) + 아이 추가 + 아이 정보 수정 */
export default function ChildMenuItems({ onClose }: { onClose: () => void }) {
  const nav = useNavigate()
  const session = useAuth()
  const list = useChildren()
  const activeId = getActiveChildId()
  return (
    <>
      {list.length > 0 && (
        <>
          {list.map((c) => (
            <button key={c.id} role="menuitem" className="cm-item" onClick={async () => { onClose(); if (c.id !== activeId) await switchChild(c.id) }}>
              <Baby size={15} style={{ color: c.id === activeId ? 'var(--brand)' : 'var(--text-faint)' }} />
              <span style={{ flex: 1, fontWeight: c.id === activeId ? 800 : 600 }}>{c.name ?? '우리 아이'} <span style={{ fontSize: 11.5, color: 'var(--text-faint)', fontWeight: 600 }}>{ageLabel(c.birthDate)}</span></span>
              {c.id === activeId && <Check size={14} style={{ color: 'var(--brand)' }} />}
            </button>
          ))}
          <div className="cm-divider" />
        </>
      )}
      {session && (
        <button role="menuitem" className="cm-item" onClick={() => { onClose(); nav('/onboarding?add=1') }}>
          <Plus size={15} /> 아이 추가
        </button>
      )}
      <button role="menuitem" className="cm-item" onClick={() => { onClose(); nav('/onboarding?edit=1') }}>
        <Pencil size={15} /> 아이 정보 수정
      </button>
    </>
  )
}
