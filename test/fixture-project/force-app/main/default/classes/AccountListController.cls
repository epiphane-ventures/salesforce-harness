public with sharing class AccountListController {
    public class AccountRow {
        @AuraEnabled public String name { get; set; }
        @AuraEnabled public Decimal revenue { get; set; }
        @AuraEnabled public Boolean isActive;
        @AuraEnabled public List<String> tags;
    }
    @AuraEnabled(cacheable=true)
    public static List<Account> getAccounts(String filter) {
        return [SELECT Id, Name FROM Account LIMIT 10];
    }
    @AuraEnabled
    public static List<AccountRow> getRows() { return new List<AccountRow>(); }
    @AuraEnabled
    public static Map<String, Integer> getCounts() { return null; }
    @AuraEnabled
    public static String saveNote(Id recordId, String note) { return 'ok'; }
}
