/**
 * End-of-Day Cozy Parchment Ledger Breakdown.
 */
export function showDailyLedger(shopModal, state, onNextDay) {
  const l = state.todayLedger;
  const totalIn =
    l.daycareCoins +
    l.adoptionCoins +
    l.questCoins +
    l.stallCoins +
    l.donationCoins +
    l.grantCoins;
  const net = totalIn - l.spentCoins;

  shopModal.open(
    `
    <div class="modal-header">
      <h2>🌙 Day ${state.day} — Sanctuary Daily Ledger</h2>
      <span class="tag good">Auto-Saved ✓</span>
    </div>
    <table class="ledger-table">
      <tr><td>🥐 Doggy Daycare Payouts</td><td>+${l.daycareCoins} 🪙</td></tr>
      <tr><td>💌 Adoption Stipends (${l.dogsAdopted} adopted)</td><td>+${l.adoptionCoins} 🪙</td></tr>
      <tr><td>📋 Bark Board Odd Jobs</td><td>+${l.questCoins} 🪙</td></tr>
      <tr><td>🍪 Craft Market Stall Sales</td><td>+${l.stallCoins} 🪙</td></tr>
      <tr><td>🏡 Gate Donation Box & Mayor Grants</td><td>+${l.donationCoins + l.grantCoins} 🪙</td></tr>
      <tr><td>🛍️ Supplies & Sanctuary Builds</td><td>-${l.spentCoins} 🪙</td></tr>
      <tr style="font-size:15.5px;border-top:2px solid #5E3B1E;">
        <td><strong>Net Day ${state.day} Balance</strong></td>
        <td><strong>${net >= 0 ? '+' : ''}${net} 🪙 (Total: ${state.coins} 🪙)</strong></td>
      </tr>
    </table>
    <div class="tag-row" style="margin:10px 0;">
      <span class="tag info">🐾 Rescued Today: ${l.dogsRescued}</span>
      <span class="tag good">🔔 Traits Taught: ${l.traitsTaught}</span>
      <span class="tag">⭐ Reputation: ${state.reputation}</span>
      <span class="tag">🌸 Sanctuary Charm: ${state.charm}</span>
    </div>
    <div style="display:flex;justify-content:flex-end;margin-top:12px;">
      <button class="action-btn primary large" id="btn-wake-next" type="button">🌅 Wake Up — Start Day ${state.day + 1}</button>
    </div>
  `,
    (root) => {
      root.querySelector('#btn-wake-next').addEventListener('click', () => {
        shopModal.close();
        onNextDay();
      });
    },
    null
  );
}
