import { ChevronRight } from 'lucide-react';

export function RoomSettingsList({ rows }) {
    return <dl className="game-room-settings">{rows.map(row =>
        <div key={row.key} data-setting={row.key}>
            <dt>
                <details>
                    <summary><strong>{row.label}</strong><ChevronRight size={16} aria-hidden="true" /></summary>
                    <p>{row.description}</p>
                </details>
            </dt>
            <dd><span>{row.value}</span></dd>
        </div>)}
    </dl>;
}
