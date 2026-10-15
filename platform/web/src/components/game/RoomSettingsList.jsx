import { ChevronRight } from 'lucide-react';
import { VariantDescription } from './VariantDescription.jsx';

export function RoomSettingsList({ rows }) {
    return <dl className="game-room-settings">{rows.map(row =>
        <div key={row.key} data-setting={row.key}>
            <dt>
                <details>
                    <summary><strong>{row.label}</strong><ChevronRight size={16} aria-hidden="true" /></summary>
                    <VariantDescription description={row.description} />
                </details>
            </dt>
            <dd><span>{row.value}</span></dd>
        </div>)}
    </dl>;
}
