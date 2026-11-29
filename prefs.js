import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const PANEL_POSITIONS = [
    ['left', 'Kiri'],
    ['center', 'Tengah'],
    ['right', 'Kanan'],
];

const VISUAL_STYLES = [
    ['glass', 'Glass (Transparan)'],
    ['glass-dark', 'Glass Gelap (Transparan)'],
    ['openbar', 'Terhubung ke Open Bar'],
    ['solid', 'Solid'],
];

function isOpenBarInstalled() {
    return [
        `${GLib.get_home_dir()}/.local/share/gnome-shell/extensions/openbar@neuromorph/schemas`,
        '/usr/share/gnome-shell/extensions/openbar@neuromorph/schemas',
    ].some((p) => GLib.file_test(p, GLib.FileTest.IS_DIR));
}

function makeComboRow(title, items, settings, key, onChange) {
    const model = new Gtk.StringList();
    for (const [, label] of items) model.append(label);
    const cur = settings.get_string(key);
    const idx = Math.max(0, items.findIndex(([k]) => k === cur));
    const row = new Adw.ComboRow({title, model, selected: idx});
    row.connect('notify::selected', () => {
        const next = items[row.selected]?.[0];
        if (next && settings.get_string(key) !== next) settings.set_string(key, next);
        if (onChange) onChange(next);
    });
    return row;
}

export default class DartWeatherPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(500, 520);

        const page = new Adw.PreferencesPage({
            title: 'Dart Weather',
            icon_name: 'weather-few-clouds-symbolic',
        });

        const weatherGroup = new Adw.PreferencesGroup({title: 'Lokasi & Pembaruan'});
        const cityRow = new Adw.EntryRow({
            title: 'Lokasi Default',
            text: settings.get_string('default-city'),
            show_apply_button: true,
        });
        cityRow.connect('apply', () => {
            settings.set_string('default-city', cityRow.get_text().trim() || 'auto');
        });
        weatherGroup.add(cityRow);

        const intervalRow = new Adw.SpinRow({
            title: 'Interval Pembaruan (detik)',
            adjustment: new Gtk.Adjustment({
                lower: 30,
                upper: 600,
                step_increment: 15,
                value: settings.get_int('refresh-interval'),
            }),
        });
        settings.bind('refresh-interval', intervalRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        weatherGroup.add(intervalRow);

        const panelGroup = new Adw.PreferencesGroup({title: 'Top Bar GNOME'});
        panelGroup.add(makeComboRow('Posisi di Top Bar', PANEL_POSITIONS, settings, 'panel-position'));

        const showCityRow = new Adw.SwitchRow({title: 'Tampilkan Nama Kota di Top Bar'});
        settings.bind('show-city-in-panel', showCityRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        panelGroup.add(showCityRow);

        const styleGroup = new Adw.PreferencesGroup({
            title: 'Tampilan Kartu, Glass & Open Bar',
            description: isOpenBarInstalled()
                ? 'Open Bar terdeteksi — pilih "Terhubung ke Open Bar" untuk sinkronisasi otomatis.'
                : 'Pilih gaya Glass transparan, Solid, atau pasang Open Bar untuk sinkronisasi.',
        });

        const opacityRow = new Adw.SpinRow({
            title: 'Opasitas Glass (%)',
            adjustment: new Gtk.Adjustment({
                lower: 45,
                upper: 96,
                step_increment: 5,
                value: settings.get_int('glass-opacity'),
            }),
        });
        settings.bind('glass-opacity', opacityRow, 'value', Gio.SettingsBindFlags.DEFAULT);

        const syncOpacity = (val) => opacityRow.set_sensitive(val === 'glass' || val === 'glass-dark');
        const styleRow = makeComboRow('Mode Tampilan', VISUAL_STYLES, settings, 'visual-style', syncOpacity);
        syncOpacity(settings.get_string('visual-style'));

        styleGroup.add(styleRow);
        styleGroup.add(opacityRow);

        page.add(weatherGroup);
        page.add(panelGroup);
        page.add(styleGroup);
        window.add(page);
    }
}
