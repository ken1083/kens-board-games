// ─────────────────────────────────────────────────────────────────────────
// Catan · ResourcePickerModal — generic 1- or 2-resource chooser
// ─────────────────────────────────────────────────────────────────────────
// Used by Year of Plenty (count=2) and Monopoly (count=1).

import React, { useState } from 'react';
import { HUD_PALETTE } from '../theme.js';
import { RES_LIST, RES_LABEL_CH } from '../resources.jsx';
import { ResourceCardFace } from '../ResourceCard.jsx';
import { overlay, modalBox, secondaryBtn } from './modalStyles.js';
import { useDraggable } from './useDraggable.js';

export default function ResourcePickerModal({
    title,
    sub,
    count = 1,
    onPick,
    onCancel,
    cancelLabel = '取消',
}) {
    const [picks, setPicks] = useState([]);
    const { transform, handleProps, handleStyle } = useDraggable();
    const click = (r) => {
        const next = [...picks, r];
        if (next.length >= count) {
            onPick?.(next);
            setPicks([]);
        } else {
            setPicks(next);
        }
    };

    return (
        <div style={overlay}>
            <div style={{ ...modalBox(), transform }}>
                <div {...handleProps} title="拖拽移动" style={{ marginBottom: 14, ...handleStyle }}>
                    <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{title}</div>
                    <div style={{ fontSize: 12, color: HUD_PALETTE.inkSoft }}>{sub}</div>
                </div>
                {picks.length > 0 && (
                    <div style={{ fontSize: 11, marginBottom: 10 }}>
                        已选：{picks.map(p => (
                            <strong key={p} style={{ marginRight: 6 }}>{RES_LABEL_CH[p]}</strong>
                        ))}
                    </div>
                )}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 14 }}>
                    {RES_LIST.map(r => (
                        <button
                            key={r}
                            type="button"
                            onClick={() => click(r)}
                            style={{
                                padding: 0,
                                border: `2px solid ${HUD_PALETTE.rule}`,
                                borderRadius: 10,
                                background: HUD_PALETTE.cream,
                                cursor: 'pointer',
                                fontFamily: 'inherit',
                            }}
                        >
                            <div style={{
                                padding: 6,
                                display: 'flex', flexDirection: 'column', alignItems: 'center',
                                minWidth: 60,
                            }}>
                                <div style={{ width: 48, height: 64 }}>
                                    <ResourceCardFace resource={r} showLabel={false} />
                                </div>
                                <div style={{ fontSize: 10, marginTop: 4, fontWeight: 600 }}>
                                    {RES_LABEL_CH[r]}
                                </div>
                            </div>
                        </button>
                    ))}
                </div>
                {onCancel && (
                    <div style={{ textAlign: 'right' }}>
                        <button type="button" onClick={onCancel} style={secondaryBtn()}>{cancelLabel}</button>
                    </div>
                )}
            </div>
        </div>
    );
}
